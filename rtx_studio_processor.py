import os
import io
import math
import time
import requests
import numpy as np
import cv2
import scipy.ndimage as ndimage
from PIL import Image, ImageEnhance, ImageFilter
import torch
import torch.nn.functional as F
from torchvision import transforms
from transformers import AutoModelForImageSegmentation
import spandrel

MODELS_DIR = os.path.abspath("models")
REALESRGAN_URL = "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth"
REALESRGAN_PATH = os.path.join(MODELS_DIR, "RealESRGAN_x4plus.pth")


def download_file_if_missing(url: str, target_path: str):
    os.makedirs(os.path.dirname(target_path), exist_ok=True)
    if os.path.exists(target_path) and os.path.getsize(target_path) > 10_000_000:
        return target_path

    print(f"Downloading {os.path.basename(target_path)}...", flush=True)
    tmp_path = target_path + ".part"
    with requests.get(url, stream=True, timeout=120, headers={"User-Agent": "Mozilla/5.0"}) as r:
        r.raise_for_status()
        total = int(r.headers.get("content-length", 0))
        done = 0
        with open(tmp_path, "wb") as f:
            for chunk in r.iter_content(chunk_size=1024 * 256):
                if chunk:
                    f.write(chunk)
                    done += len(chunk)
                    if total and done % (8 * 1024 * 1024) < 1024 * 256:
                        print(f"  {done / 1e6:.1f} / {total / 1e6:.1f} MB ({done * 100 / total:.0f}%)", flush=True)
    os.replace(tmp_path, target_path)
    print(f"Downloaded {os.path.basename(target_path)}!", flush=True)
    return target_path


class RTXStudioProcessor:
    """
    Local GPU Studio Product Image Pipeline optimized for NVIDIA RTX 4060 (8GB VRAM):
      1. Real-ESRGAN x4plus (FP16 tiled) -> removes JPEG artifacts, restores crisp studio detail
      2. BiRefNet (1024x1024 FP16) -> state-of-the-art segmentation (handles glass, metal, wires)
      3. Foreground Edge Decontamination -> eliminates colored background fringing/halos
      4. Studio Tone & Lighting Polish -> balanced blacks, crisp metal/plastic micro-contrast
      5. 1024x1024 Pure White Studio Canvas + Realistic Multi-Layer Grounded Contact Shadow
    """

    def __init__(self, device: str = None, use_upscaler: bool = True):
        if device is None:
            device = "cuda" if torch.cuda.is_available() else "cpu"
        self.device = torch.device(device)
        self.use_fp16 = self.device.type == "cuda"
        self.use_upscaler = use_upscaler

        if self.device.type == "cuda":
            torch.backends.cudnn.benchmark = True
            torch.set_float32_matmul_precision("high")
            print(f"[RTXStudio] Using GPU: {torch.cuda.get_device_name(0)}", flush=True)
        else:
            print("[RTXStudio] WARNING: CUDA not available, falling back to CPU", flush=True)

        # 1. Load BiRefNet (high-res 1024x1024 segmentation)
        print("[RTXStudio] Loading BiRefNet (ZhengPeng7/BiRefNet)...", flush=True)
        self.seg_model = AutoModelForImageSegmentation.from_pretrained(
            "ZhengPeng7/BiRefNet", trust_remote_code=True
        )
        self.seg_model.to(self.device)
        if self.use_fp16:
            self.seg_model.half()
        self.seg_model.eval()

        self.seg_transform = transforms.Compose([
            transforms.Resize((1024, 1024), interpolation=transforms.InterpolationMode.BILINEAR),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ])

        # 2. Load Real-ESRGAN x4plus via spandrel
        self.upscaler = None
        if self.use_upscaler:
            download_file_if_missing(REALESRGAN_URL, REALESRGAN_PATH)
            print("[RTXStudio] Loading Real-ESRGAN x4plus...", flush=True)
            desc = spandrel.ModelLoader(device=self.device).load_from_file(REALESRGAN_PATH)
            self.upscaler = desc.model.to(self.device)
            if self.use_fp16:
                self.upscaler.half()
            self.upscaler.eval()

        print("[RTXStudio] All GPU models loaded and ready!", flush=True)

    @torch.inference_mode()
    def _upscale_tiled(self, img_rgb: Image.Image, tile_size: int = 384, tile_pad: int = 24) -> Image.Image:
        """Tiled FP16 Real-ESRGAN x4plus upscale (safe & fast on 8GB VRAM)."""
        if self.upscaler is None:
            return img_rgb

        arr = np.array(img_rgb, dtype=np.float32) / 255.0
        tensor = torch.from_numpy(arr).permute(2, 0, 1).unsqueeze(0).to(self.device)
        if self.use_fp16:
            tensor = tensor.half()

        _, _, h, w = tensor.shape
        scale = 4

        # If small enough (<= 512x512), run in a single pass on RTX 4060!
        if h <= 512 and w <= 512:
            out = self.upscaler(tensor).clamp_(0, 1)
        else:
            out = torch.zeros((1, 3, h * scale, w * scale), dtype=tensor.dtype, device=self.device)
            tiles_x = math.ceil(w / tile_size)
            tiles_y = math.ceil(h / tile_size)
            for y in range(tiles_y):
                for x in range(tiles_x):
                    ofs_x = x * tile_size
                    ofs_y = y * tile_size
                    input_start_x = max(ofs_x - tile_pad, 0)
                    input_end_x = min(ofs_x + tile_size + tile_pad, w)
                    input_start_y = max(ofs_y - tile_pad, 0)
                    input_end_y = min(ofs_y + tile_size + tile_pad, h)

                    input_tile = tensor[:, :, input_start_y:input_end_y, input_start_x:input_end_x]
                    output_tile = self.upscaler(input_tile).clamp_(0, 1)

                    out_start_x = ofs_x * scale
                    out_end_x = min(ofs_x + tile_size, w) * scale
                    out_start_y = ofs_y * scale
                    out_end_y = min(ofs_y + tile_size, h) * scale

                    tile_start_x = (ofs_x - input_start_x) * scale
                    tile_end_x = tile_start_x + (out_end_x - out_start_x)
                    tile_start_y = (ofs_y - input_start_y) * scale
                    tile_end_y = tile_start_y + (out_end_y - out_start_y)

                    out[:, :, out_start_y:out_end_y, out_start_x:out_end_x] = output_tile[
                        :, :, tile_start_y:tile_end_y, tile_start_x:tile_end_x
                    ]

        out_np = (out.squeeze(0).permute(1, 2, 0).float().cpu().numpy() * 255.0).round().astype(np.uint8)
        return Image.fromarray(out_np, mode="RGB")

    @torch.inference_mode()
    def _predict_mask(self, img_rgb: Image.Image) -> np.ndarray:
        """Runs BiRefNet at 1024x1024 and returns a float32 alpha mask [0..1] at image resolution."""
        w, h = img_rgb.size
        inp = self.seg_transform(img_rgb).unsqueeze(0).to(self.device)
        if self.use_fp16:
            inp = inp.half()

        preds = self.seg_model(inp)[-1].sigmoid()
        mask = F.interpolate(preds, size=(h, w), mode="bilinear", align_corners=False)
        mask_np = mask.squeeze().float().cpu().numpy()
        return np.clip(mask_np, 0.0, 1.0)

    def _clean_mask_components(self, mask: np.ndarray) -> np.ndarray:
        """Removes tiny disconnected dust/background specks while keeping all real parts of the product."""
        binary = mask > 0.35
        labeled, num = ndimage.label(binary)
        if num <= 1:
            return mask

        sizes = ndimage.sum(binary, labeled, range(1, num + 1))
        max_size = float(np.max(sizes))
        # Keep components at least 3% of the largest object (preserves multi-piece tool kits!)
        keep = np.zeros_like(binary)
        for idx, sz in enumerate(sizes, 1):
            if sz >= max_size * 0.03:
                keep |= (labeled == idx)

        # Dilate keep slightly so soft semi-transparent edges around kept components stay intact
        keep_dilated = ndimage.binary_dilation(keep, iterations=6)
        cleaned = np.where(keep_dilated, mask, 0.0)
        return cleaned.astype(np.float32)

    def _decontaminate_edges(self, rgb_np: np.ndarray, alpha: np.ndarray) -> np.ndarray:
        """
        Replaces color bleed in semi-transparent boundary pixels with nearby solid foreground colors.
        Prevents ugly dark or colored halos on pure white backgrounds.
        """
        fg_solid = (alpha > 0.92).astype(np.uint8)
        edge_band = (alpha > 0.02) & (alpha <= 0.92)
        if not np.any(edge_band) or not np.any(fg_solid):
            return rgb_np

        # Nearest solid foreground pixel color via distance transform
        _, indices = ndimage.distance_transform_edt(fg_solid == 0, return_indices=True)
        nearest_rgb = rgb_np[indices[0], indices[1]]

        # Blend only in semi-transparent border pixels
        blend = np.clip((0.92 - alpha) / 0.90, 0.0, 1.0)[..., None]
        out = rgb_np.astype(np.float32) * (1.0 - blend * 0.85) + nearest_rgb.astype(np.float32) * (blend * 0.85)
        return np.where(edge_band[..., None], np.clip(out, 0, 255), rgb_np).astype(np.uint8)

    def _studio_grade_foreground(self, rgb_np: np.ndarray, alpha: np.ndarray) -> np.ndarray:
        """
        Applies subtle e-commerce studio lighting & color polish strictly calibrated to the product pixels:
          - Gentle contrast stretch (deepens washed-out blacks, brightens clean highlights)
          - Subtle LAB CLAHE for crisp metallic/plastic micro-contrast
          - Gentle vibrance boost & mild sharpening
        """
        fg_idx = alpha > 0.5
        if np.sum(fg_idx) < 500:
            return rgb_np

        # Convert to LAB for luminance-only studio tone refinement
        bgr = cv2.cvtColor(rgb_np, cv2.COLOR_RGB2BGR)
        lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
        L, A, B = cv2.split(lab)

        # 1. Gentle percentile tone normalization on foreground L channel
        fg_L = L[fg_idx].astype(np.float32)
        p_low = np.percentile(fg_L, 1.5)
        p_high = np.percentile(fg_L, 99.2)

        L_f = L.astype(np.float32)
        if p_high - p_low > 25:
            # Target deep clean blacks (~8) and crisp bright highlights (~248), blended gently (45%)
            target_low = min(p_low, 12.0)
            target_high = max(p_high, 245.0)
            stretched = (L_f - p_low) * ((target_high - target_low) / (p_high - p_low)) + target_low
            stretched = np.clip(stretched, 0, 255)
            L_f = L_f * 0.55 + stretched * 0.45

        L_u8 = np.clip(L_f, 0, 255).astype(np.uint8)

        # 2. Subtle local studio micro-contrast (CLAHE on L)
        clahe = cv2.createCLAHE(clipLimit=1.35, tileGridSize=(8, 8))
        L_clahe = clahe.apply(L_u8)
        L_final = cv2.addWeighted(L_u8, 0.80, L_clahe, 0.20, 0)

        # 3. Slight clean vibrance boost on A/B channels (+5%)
        A_f = (A.astype(np.float32) - 128.0) * 1.05 + 128.0
        B_f = (B.astype(np.float32) - 128.0) * 1.05 + 128.0
        A_final = np.clip(A_f, 0, 255).astype(np.uint8)
        B_final = np.clip(B_f, 0, 255).astype(np.uint8)

        lab_out = cv2.merge([L_final, A_final, B_final])
        rgb_out = cv2.cvtColor(cv2.cvtColor(lab_out, cv2.COLOR_LAB2BGR), cv2.COLOR_BGR2RGB)

        # 4. Crisp subtle unsharp mask (studio lens clarity)
        blur = cv2.GaussianBlur(rgb_out, (0, 0), sigmaX=1.0)
        sharp = cv2.addWeighted(rgb_out, 1.12, blur, -0.12, 0)
        return np.clip(sharp, 0, 255).astype(np.uint8)

    def _render_studio_shadow(self, canvas_size: int, placed_alpha: np.ndarray, obj_bbox) -> np.ndarray:
        """
        Generates a realistic studio floor shadow strictly grounded beneath the product's base
        (zero artificial halo around upper lids, handles, or tall glass walls):
          1. Soft floor ambient shadow beneath the lower silhouette
          2. Tight contact shadow right along the bottom touching points
        """
        h, w = canvas_size, canvas_size
        x0, y0, x1, y1 = obj_bbox
        obj_h = max(1, y1 - y0)

        # Base pure white studio backdrop (#FFFFFF)
        bg = np.full((h, w, 3), 255.0, dtype=np.float32)

        # Compute per-column bottom-most foreground pixel (where the object meets the table)
        ys = np.arange(h, dtype=np.float32)[:, None]

        # Smooth vertical mask: 0 in top 45% of object, ramping up smoothly toward the base (y1)
        floor_weight = np.clip((ys - (y0 + obj_h * 0.42)) / (obj_h * 0.58 + 1e-5), 0.0, 1.0) ** 1.7
        floor_sil = placed_alpha * floor_weight

        # Layer 1: Soft diffuse studio floor shadow (shifted slightly down-right)
        shift_y_amb = max(8, int(obj_h * 0.022))
        shift_x_amb = max(3, int(obj_h * 0.008))
        M_amb = np.float32([[1, 0, shift_x_amb], [0, 1, shift_y_amb]])
        amb_sil = cv2.warpAffine(floor_sil, M_amb, (w, h), borderValue=0.0)
        amb_blur = cv2.GaussianBlur(amb_sil, (0, 0), sigmaX=max(18, obj_h * 0.038), sigmaY=max(10, obj_h * 0.020))
        amb_strength = 0.14

        # Layer 2: Tight grounded contact shadow (bottom 22% of object)
        contact_weight = np.clip((ys - (y0 + obj_h * 0.72)) / (obj_h * 0.28 + 1e-5), 0.0, 1.0) ** 1.4
        contact_src = placed_alpha * contact_weight

        shift_y_con = max(3, int(obj_h * 0.010))
        shift_x_con = max(1, int(obj_h * 0.003))
        M_con = np.float32([[1, 0, shift_x_con], [0, 1, shift_y_con]])
        con_sil = cv2.warpAffine(contact_src, M_con, (w, h), borderValue=0.0)
        con_blur = cv2.GaussianBlur(con_sil, (0, 0), sigmaX=max(7, obj_h * 0.015), sigmaY=max(4, obj_h * 0.008))
        con_strength = 0.17

        # Combine shadows cleanly
        total_shadow = np.clip(amb_blur * amb_strength + con_blur * con_strength, 0.0, 0.26)
        bg[:, :, 0] -= total_shadow * 255.0 * 1.01
        bg[:, :, 1] -= total_shadow * 255.0 * 1.005
        bg[:, :, 2] -= total_shadow * 255.0 * 0.995

        return np.clip(bg, 0, 255)

    def process_image(self, img_pil: Image.Image, target_size: int = 1024, padding_ratio: float = 0.085) -> Image.Image:
        """Full RTX 4060 GPU studio enhancement pipeline."""
        img_rgb = img_pil.convert("RGB")
        w, h = img_rgb.size

        # Step 1: AI Super-Resolution & JPEG Artifact Removal (Real-ESRGAN x4plus)
        if self.use_upscaler and max(w, h) < 1100:
            # Avoid blowing up huge images; cap input to 600px max before 4x -> <= 2400px
            if max(w, h) > 600:
                scale_pre = 600.0 / max(w, h)
                img_rgb = img_rgb.resize((int(w * scale_pre), int(h * scale_pre)), Image.Resampling.LANCZOS)
            img_rgb = self._upscale_tiled(img_rgb)
        elif max(w, h) > 2048:
            scale_down = 2048.0 / max(w, h)
            img_rgb = img_rgb.resize((int(w * scale_down), int(h * scale_down)), Image.Resampling.LANCZOS)

        # Step 2: High-Res AI Segmentation (BiRefNet 1024x1024)
        mask = self._predict_mask(img_rgb)
        mask = self._clean_mask_components(mask)

        # Tighten faint dust while keeping smooth anti-aliased borders
        mask = np.clip((mask - 0.04) / 0.92, 0.0, 1.0)

        # Find tight bounding box
        ys, xs = np.where(mask > 0.15)
        if len(xs) == 0 or len(ys) == 0:
            # Fallback: just frame original cleanly on white
            canvas = Image.new("RGB", (target_size, target_size), (255, 255, 255))
            img_rgb.thumbnail((int(target_size * 0.85), int(target_size * 0.85)), Image.Resampling.LANCZOS)
            ox = (target_size - img_rgb.width) // 2
            oy = (target_size - img_rgb.height) // 2
            canvas.paste(img_rgb, (ox, oy))
            return canvas

        x0, x1 = int(xs.min()), int(xs.max()) + 1
        y0, y1 = int(ys.min()), int(ys.max()) + 1

        # Pad crop slightly by 4px so anti-aliased edge isn't clipped
        ih, iw = mask.shape
        x0 = max(0, x0 - 4)
        y0 = max(0, y0 - 4)
        x1 = min(iw, x1 + 4)
        y1 = min(ih, y1 + 4)

        rgb_crop = np.array(img_rgb)[y0:y1, x0:x1]
        alpha_crop = mask[y0:y1, x0:x1]

        # Step 3: Edge color decontamination & Studio tone polish
        rgb_crop = self._decontaminate_edges(rgb_crop, alpha_crop)
        rgb_crop = self._studio_grade_foreground(rgb_crop, alpha_crop)

        # Step 4: Resize cleanly to fit square studio canvas with balanced margins
        ch, cw = alpha_crop.shape
        max_dim = int(target_size * (1.0 - 2.0 * padding_ratio))
        scale = min(max_dim / cw, max_dim / ch)
        new_w = max(1, int(round(cw * scale)))
        new_h = max(1, int(round(ch * scale)))

        interp = cv2.INTER_AREA if scale < 1.0 else cv2.INTER_LANCZOS4
        rgb_scaled = cv2.resize(rgb_crop, (new_w, new_h), interpolation=interp)
        alpha_scaled = cv2.resize(alpha_crop, (new_w, new_h), interpolation=interp)
        alpha_scaled = np.clip(alpha_scaled, 0.0, 1.0)

        # Center horizontally, slightly higher vertically (+1% room at bottom for studio shadow)
        off_x = (target_size - new_w) // 2
        off_y = max(int(target_size * padding_ratio * 0.7), (target_size - new_h) // 2 - int(target_size * 0.01))

        # Place alpha on full canvas for shadow rendering
        placed_alpha = np.zeros((target_size, target_size), dtype=np.float32)
        placed_alpha[off_y:off_y + new_h, off_x:off_x + new_w] = alpha_scaled

        placed_rgb = np.full((target_size, target_size, 3), 255.0, dtype=np.float32)
        placed_rgb[off_y:off_y + new_h, off_x:off_x + new_w] = rgb_scaled.astype(np.float32)

        # Step 5: Render realistic studio white background + soft grounded shadow
        bg_with_shadow = self._render_studio_shadow(
            target_size, placed_alpha, (off_x, off_y, off_x + new_w, off_y + new_h)
        )

        # Composite product cleanly over studio shadow canvas
        a3 = placed_alpha[..., None]
        final = placed_rgb * a3 + bg_with_shadow * (1.0 - a3)
        final_u8 = np.clip(final, 0, 255).round().astype(np.uint8)

        return Image.fromarray(final_u8, mode="RGB")
