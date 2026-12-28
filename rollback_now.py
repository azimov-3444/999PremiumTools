import os
import json
import pymongo
from dotenv import load_dotenv

load_dotenv()
mongo_uri = os.getenv("MONGO_URI", "mongodb+srv://Kyro_Project:azimov_3444@cluster0.mgauugq.mongodb.net/premium_tools_db?retryWrites=true&w=majority&appName=Cluster0")

def rollback():
    print("Loading backup...")
    backup_file = "backups/mongodb_before_rtx_studio_2026-12-28.json"
    if not os.path.exists(backup_file):
        backup_file = "backup_products_api.json"
    with open(backup_file, "r", encoding="utf-8") as f:
        products = json.load(f)
    print(f"Loaded {len(products)} products from backup.")

    print("Connecting to MongoDB Atlas...")
    client = pymongo.MongoClient(mongo_uri, tlsAllowInvalidCertificates=True, serverSelectionTimeoutMS=15000)
    try:
        db = client["premium_tools_db"]
        col = db["products"]

        reqs = []
        for p in products:
            reqs.append(
                pymongo.UpdateOne(
                    {"id": p["id"]},
                    {"$set": {"image": p.get("image"), "images": p.get("images", [])}}
                )
            )

        print(f"Executing rollback bulk write of {len(reqs)} items...")
        res = col.bulk_write(reqs, ordered=False)
        print(f"Rollback Complete! Matched: {res.matched_count}, Modified: {res.modified_count}")
    finally:
        client.close()

if __name__ == "__main__":
    rollback()
