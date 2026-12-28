import { MongoClient } from 'mongodb';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '.env') });

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const MONGO_URI = process.env.MONGO_URI || 'mongodb+srv://Kyro_Project:azimov_3444@cluster0.mgauugq.mongodb.net/premium_tools_db?retryWrites=true&w=majority&appName=Cluster0';
const MONGO_DB_NAME = 'premium_tools_db';

async function applyStudioImages() {
    const progressFile = path.join(__dirname, 'studio_processing_progress.json');
    if (!fs.existsSync(progressFile)) {
        console.error('Progress file studio_processing_progress.json not found.');
        return;
    }

    const processedMap = JSON.parse(fs.readFileSync(progressFile, 'utf-8'));
    const totalProcessed = Object.keys(processedMap).length;
    console.log(`Loaded ${totalProcessed} processed products mapping.`);

    const client = new MongoClient(MONGO_URI, {
        tls: true,
        tlsAllowInvalidCertificates: true,
        serverSelectionTimeoutMS: 15000
    });

    try {
        console.log('Connecting to MongoDB Atlas...');
        await client.connect();
        console.log('Connected.');
        const db = client.db(MONGO_DB_NAME);
        const col = db.collection('products');

        const operations = [];
        for (const [pidStr, urlMap] of Object.entries(processedMap)) {
            const pid = parseInt(pidStr, 10);
            const urls = Object.values(urlMap);
            const mainNewUrl = urls[0];

            if (mainNewUrl) {
                operations.push({
                    updateOne: {
                        filter: { id: pid },
                        update: {
                            $set: {
                                image: mainNewUrl,
                                images: urls.map((url, idx) => ({
                                    url: url,
                                    is_primary: idx === 0
                                }))
                            }
                        }
                    }
                });
            }
        }

        console.log(`Prepared ${operations.length} bulk operations. Executing in batches...`);
        const BATCH_SIZE = 250;
        let totalModified = 0;

        for (let i = 0; i < operations.length; i += BATCH_SIZE) {
            const batch = operations.slice(i, i + BATCH_SIZE);
            const res = await col.bulkWrite(batch, { ordered: false });
            totalModified += (res.modifiedCount || 0) + (res.matchedCount || 0);
            console.log(`Batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(operations.length / BATCH_SIZE)} completed (${totalModified} matched/updated).`);
        }

        console.log(`\nALL DONE! Successfully updated ${totalModified} products with white background studio images in MongoDB!`);
    } catch (err) {
        console.error('Apply error:', err);
    } finally {
        await client.close();
        console.log('MongoDB connection closed.');
    }
}

applyStudioImages();
