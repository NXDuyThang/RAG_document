const mongoose = require('mongoose');
const pdfParse = require('pdf-parse');

async function run() {
  await mongoose.connect('mongodb+srv://admin:Admin123%40@nks-cluster.yqf5r.mongodb.net/nks-demo?retryWrites=true&w=majority&appName=NKS-Cluster');
  const db = mongoose.connection.db;
  const bucket = new mongoose.mongo.GridFSBucket(db, { bucketName: 'document_files' });
  
  const files = await bucket.find({ contentType: 'application/pdf' }).toArray();
  if (files.length === 0) {
    console.log("No PDFs found");
    process.exit(0);
  }
  
  const file = files[0];
  console.log("Processing", file.filename);
  
  const chunks = [];
  const stream = bucket.openDownloadStream(file._id);
  stream.on('data', chunk => chunks.push(chunk));
  stream.on('end', async () => {
    const buffer = Buffer.concat(chunks);
    await pdfParse(buffer, {
      pagerender: async (pageData) => {
        const textContent = await pageData.getTextContent();
        console.log("Page 1 items (first 10):");
        for (let i = 0; i < 10; i++) {
            const item = textContent.items[i];
            if (item) {
                console.log(item.str, item.fontName, textContent.styles[item.fontName]?.fontFamily);
            }
        }
        process.exit(0);
      }
    });
  });
}

run().catch(console.error);
