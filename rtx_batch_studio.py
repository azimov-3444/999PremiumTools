import os
import io
import re
import gc
import sys
import json
import time
import shutil
import hashlib
from concurrent.futures import ThreadPoolExecutor
from collections import OrderedDict
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry
from PIL import Image
import torch
from rtx_studio_processor import RTXStudioProcessor

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

BACKUP_PATH = "backup_products_api.json"
OUTPUT_DIR = os.path.abspath(os.path.join("public", "products_studio"))
URL_CACHE_DIR = os.path.abspath(os.path.join("temp_catalog_images", "rtx_url_cache"))
PROGRESS_FILE = "rtx_studio_progress.json"
COMPAT_PROGRESS_FILE = "studio_processing_progress.json"

TARGET_SIZE = 1024
PADDING_RATIO = 0.085
JPEG_QUALITY = 93
PREFETCH_WORKERS = 8
PREFETCH_WINDOW = 20

os.makedirs(OUTPUT_DIR, exist_ok=True)
os.makedirs(URL_CACHE_DIR, exist_ok=True)


def build_http_session() -> requests.Session:
    session = requests.Session()
    retry = Retry(total=2, backoff_factor=0.5, status_forcelist=[429, 500, 502, 503, 504])
    adapter = HTTPAdapter(pool_connections=16, pool_maxsize=16, max_retries=retry)
    session.mount("http://", adapter)
    session.mount("https://", adapter)
    session.headers.update({"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"})
    return session


def get_product_urls(p: dict) -> list[str]:
    urls = []
    img = p.get("image")
    if isinstance(img, str) and img.startswith("http"):
        urls.append(img)
    if isinstance(p.get("images"), list):
        for item in p["images"]:
            u = item.get("url") if isinstance(item, dict) else item
            if isinstance(u, str) and u.startswith("http") and u not in urls:
                urls.append(u)
    return urls


def url_hash(url: str) -> str:
    return hashlib.sha1(url.encode("utf-8")).hexdigest()[:16]


def fetch_best_image(session: requests.Session, url: str, fallback_paths: list[str]):
    """
    1. Try uncropped full-res original URL (if thumbnail pattern matches)
    2. Try exact catalog URL
    3. Fall back to any existing local file on disk
    """
    m = re.match(r"^(https?://.+\.(?:jpg|jpeg|png|webp))\.\d+x\d+_q\d+_crop-scale\.\w+$", url, re.I)
    if m:
        orig_url = m.group(1)
        try:
            r = session.get(orig_url, timeout=10)
            if r.status_code == 200 and len(r.content) > 4000:
                img = Image.open(io.BytesIO(r.content))
                img.load()
                return img, "fullres"
        except Exception:
            pass

    try:
        r = session.get(url, timeout=12)
        if r.status_code == 200 and len(r.content) > 1000:
            img = Image.open(io.BytesIO(r.content))
            img.load()
            return img, "thumb"
    except Exception:
        pass

    for fp in fallback_paths:
        if fp and os.path.exists(fp) and os.path.getsize(fp) > 1000:
            try:
                with open(fp, "rb") as f:
                    data = f.read()
                img = Image.open(io.BytesIO(data))
                img.load()
                return img, "local_fallback"
            except Exception:
                pass

    return None, "failed"


def atomic_save_jpeg(img: Image.Image, dst_path: str, quality: int = JPEG_QUALITY):
    tmp_path = dst_path + ".tmp.jpg"
    img.save(tmp_path, "JPEG", quality=quality, optimize=True)
    os.replace(tmp_path, dst_path)


def atomic_copy(src_path: str, dst_path: str):
    tmp_path = dst_path + ".tmp.jpg"
    shutil.copyfile(src_path, tmp_path)
    os.replace(tmp_path, dst_path)


def load_json(path: str) -> dict:
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {}
    return {}


def save_json_atomic(path: str, data: dict):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp, path)


def run_batch():
    if not os.path.exists(BACKUP_PATH):
        print(f"ERROR: {BACKUP_PATH} not found!", flush=True)
        return

    with open(BACKUP_PATH, "r", encoding="utf-8") as f:
        products = json.load(f)

    # Map every unique URL -> list of (pid, out_filename, rel_url) targets
    url_to_targets = OrderedDict()
    product_targets = OrderedDict()  # pid -> list of (url, out_filename, rel_url)

    for p in products:
        pid = str(p.get("id"))
        urls = get_product_urls(p)
        if not urls:
            continue
        entries = []
        for idx, u in enumerate(urls):
            out_filename = f"{pid}_{idx}.jpg" if idx > 0 else f"{pid}.jpg"
            rel_url = f"/products_studio/{out_filename}"
            entries.append((u, out_filename, rel_url))
            url_to_targets.setdefault(u, []).append((pid, out_filename, rel_url))
        product_targets[pid] = entries

    total_products = len(product_targets)
    total_unique_urls = len(url_to_targets)
    print(f"Catalog loaded: {total_products} products with images, {total_unique_urls} unique URLs.", flush=True)

    rtx_progress = load_json(PROGRESS_FILE)
    done_urls = set(rtx_progress.get("done_urls", []))
    failed_urls = dict(rtx_progress.get("failed_urls", {}))

    # Determine which unique URLs still need GPU processing
    pending_urls = []
    skipped_urls = 0
    for u, targets in url_to_targets.items():
        cache_path = os.path.join(URL_CACHE_DIR, f"{url_hash(u)}.jpg")
        all_outputs_exist = all(
            os.path.exists(os.path.join(OUTPUT_DIR, fn)) and os.path.getsize(os.path.join(OUTPUT_DIR, fn)) > 5000
            for _, fn, _ in targets
        )
        if u in done_urls and all_outputs_exist:
            skipped_urls += 1
            continue
        if u in done_urls and os.path.exists(cache_path) and os.path.getsize(cache_path) > 5000:
            for _, fn, _ in targets:
                dst = os.path.join(OUTPUT_DIR, fn)
                if not os.path.exists(dst) or os.path.getsize(dst) <= 5000:
                    atomic_copy(cache_path, dst)
            skipped_urls += 1
            continue
        pending_urls.append(u)

    print(f"Already completed: {skipped_urls} | Remaining to process on RTX 4060: {len(pending_urls)}", flush=True)

    if pending_urls:
        processor = RTXStudioProcessor()
        session = build_http_session()

        stats = {"fullres": 0, "thumb": 0, "local_fallback": 0, "failed": 0, "processed": 0}
        t_start = time.perf_counter()

        def download_job(url_item):
            targets = url_to_targets[url_item]
            fallbacks = [os.path.join(OUTPUT_DIR, fn) for _, fn, _ in targets]
            img, src_kind = fetch_best_image(session, url_item, fallbacks)
            return url_item, img, src_kind

        with ThreadPoolExecutor(max_workers=PREFETCH_WORKERS) as pool:
            # Submit sliding window of downloads so GPU never waits
            futures = OrderedDict()
            next_idx = 0

            while next_idx < min(PREFETCH_WINDOW, len(pending_urls)):
                u = pending_urls[next_idx]
                futures[u] = pool.submit(download_job, u)
                next_idx += 1

            completed_in_run = 0
            while futures:
                u, fut = futures.popitem(last=False)

                # Refill prefetch window
                if next_idx < len(pending_urls):
                    nu = pending_urls[next_idx]
                    futures[nu] = pool.submit(download_job, nu)
                    next_idx += 1

                _, img, src_kind = fut.result()
                completed_in_run += 1

                if img is None:
                    stats["failed"] += 1
                    failed_urls[u] = "download_and_fallback_failed"
                    print(f"  [WARN] Failed to load URL: {u}", flush=True)
                else:
                    stats[src_kind] = stats.get(src_kind, 0) + 1
                    cache_path = os.path.join(URL_CACHE_DIR, f"{url_hash(u)}.jpg")
                    try:
                        studio_img = processor.process_image(
                            img, target_size=TARGET_SIZE, padding_ratio=PADDING_RATIO
                        )
                    except torch.cuda.OutOfMemoryError:
                        torch.cuda.empty_cache()
                        gc.collect()
                        img_small = img.copy()
                        img_small.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
                        studio_img = processor.process_image(
                            img_small, target_size=TARGET_SIZE, padding_ratio=PADDING_RATIO
                        )
                    except Exception as e:
                        stats["failed"] += 1
                        failed_urls[u] = str(e)
                        print(f"  [ERROR] GPU processing failed for {u}: {e}", flush=True)
                        studio_img = None

                    if studio_img is not None:
                        atomic_save_jpeg(studio_img, cache_path, quality=JPEG_QUALITY)
                        for _, fn, _ in url_to_targets[u]:
                            atomic_copy(cache_path, os.path.join(OUTPUT_DIR, fn))
                        done_urls.add(u)
                        failed_urls.pop(u, None)
                        stats["processed"] += 1

                if completed_in_run % 50 == 0:
                    torch.cuda.empty_cache()
                    gc.collect()

                if completed_in_run % 20 == 0 or completed_in_run == len(pending_urls):
                    elapsed = time.perf_counter() - t_start
                    rate = completed_in_run / max(elapsed, 0.1)
                    remaining = len(pending_urls) - completed_in_run
                    eta_min = (remaining / max(rate, 0.01)) / 60.0
                    pct = (skipped_urls + completed_in_run) * 100.0 / total_unique_urls
                    print(
                        f"[{skipped_urls + completed_in_run}/{total_unique_urls}] ({pct:.1f}%) "
                        f"| {rate:.2f} img/s | ETA: {eta_min:.1f} min "
                        f"| fullres={stats['fullres']} thumb={stats['thumb']} fallback={stats['local_fallback']} err={stats['failed']}",
                        flush=True,
                    )
                    save_json_atomic(
                        PROGRESS_FILE,
                        {
                            "done_urls": sorted(done_urls),
                            "failed_urls": failed_urls,
                            "stats": stats,
                            "updated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
                        },
                    )

    # Rebuild compatible studio_processing_progress.json for apply_studio_images.py / apply_studio_images_to_db.js
    compat_map = {}
    for pid, entries in product_targets.items():
        pmap = {}
        for u, fn, rel_url in entries:
            fp = os.path.join(OUTPUT_DIR, fn)
            if os.path.exists(fp) and os.path.getsize(fp) > 1000:
                pmap[u] = rel_url
        if pmap:
            compat_map[pid] = pmap

    save_json_atomic(COMPAT_PROGRESS_FILE, compat_map)

    # Also update local products_studio_catalog.json
    updated_local = 0
    for p in products:
        pid = str(p.get("id"))
        if pid in compat_map:
            rel_urls = list(compat_map[pid].values())
            p["image"] = rel_urls[0]
            p["images"] = [{"url": ru, "is_primary": i == 0} for i, ru in enumerate(rel_urls)]
            updated_local += 1

    with open("products_studio_catalog.json", "w", encoding="utf-8") as f:
        json.dump(products, f, ensure_ascii=False, indent=2)

    print("\n" + "=" * 60, flush=True)
    print("RTX 4060 STUDIO BATCH COMPLETE!", flush=True)
    print(f"Unique URLs processed: {len(done_urls)}/{total_unique_urls}", flush=True)
    print(f"Failed URLs: {len(failed_urls)}", flush=True)
    print(f"Products mapped in {COMPAT_PROGRESS_FILE}: {len(compat_map)}/{total_products}", flush=True)
    print(f"Updated products_studio_catalog.json: {updated_local} products", flush=True)
    print("=" * 60, flush=True)


if __name__ == "__main__":
    run_batch()
