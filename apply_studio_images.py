import os
import json
import pymongo
from dotenv import load_dotenv

load_dotenv()
mongo_uri = os.getenv("MONGO_URI", "mongodb+srv://Kyro_Project:azimov_3444@cluster0.mgauugq.mongodb.net/premium_tools_db?retryWrites=true&w=majority&appName=Cluster0")

STUDIO_CDN_ORIGIN = "https://999-premium-tools.vercel.app"

def to_live_url(u: str) -> str:
    if u.startswith("/"):
        return f"{STUDIO_CDN_ORIGIN}{u}"
    return u

def apply_studio_images():
    progress_file = "studio_processing_progress.json"
    if not os.path.exists(progress_file):
        print(f"Error: {progress_file} not found!")
        return

    with open(progress_file, "r", encoding="utf-8") as f:
        processed_map = json.load(f)

    print(f"Loaded {len(processed_map)} processed products mapping.")
    
    # Also update backup_products_api.json locally for offline/storefront read
    if os.path.exists("backup_products_api.json"):
        with open("backup_products_api.json", "r", encoding="utf-8") as f:
            local_products = json.load(f)
        
        updated_local = 0
        for p in local_products:
            pid_str = str(p.get("id"))
            if pid_str in processed_map:
                urls = list(processed_map[pid_str].values())
                if urls:
                    p["image"] = urls[0]
                    p["images"] = [{"url": u, "is_primary": idx == 0} for idx, u in enumerate(urls)]
                    updated_local += 1
                    
        with open("products_studio_catalog.json", "w", encoding="utf-8") as f:
            json.dump(local_products, f, ensure_ascii=False, indent=2)
        print(f"Updated local studio catalog saved to products_studio_catalog.json ({updated_local} products).")

    # Connect to MongoDB
    print("Connecting to MongoDB Atlas...")
    client = pymongo.MongoClient(mongo_uri, tlsAllowInvalidCertificates=True, serverSelectionTimeoutMS=15000)
    try:
        db = client["premium_tools_db"]
        col = db["products"]

        requests_list = []
        for pid_str, url_map in processed_map.items():
            pid = int(pid_str)
            urls = [to_live_url(u) for u in url_map.values()]
            main_url = urls[0]
            images_list = [{"url": u, "is_primary": idx == 0} for idx, u in enumerate(urls)]

            requests_list.append(
                pymongo.UpdateOne(
                    {"id": pid},
                    {"$set": {"image": main_url, "images": images_list}}
                )
            )

        print(f"Executing bulk write of {len(requests_list)} updates...")
        res = col.bulk_write(requests_list, ordered=False)
        print(f"MongoDB Update Complete! Matched: {res.matched_count}, Modified: {res.modified_count}")
    except Exception as e:
        print(f"MongoDB Note/Error: {e}")
    finally:
        client.close()

if __name__ == "__main__":
    apply_studio_images()
