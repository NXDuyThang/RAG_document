const { MongoClient } = require('mongodb');

async function main() {
  const client = new MongoClient('mongodb+srv://xuanthanghhd_db_user:ANTmZ8jjzbjYf0SH@cluster0.ny7dal4.mongodb.net/?appName=Cluster0');
  await client.connect();
  const db = client.db('document_rag_demo');
  
  // Find the latest relation
  const relations = await db.collection('document_relations').find({}).sort({created_at: -1}).limit(5).toArray();
  console.log('Latest relations:', relations.map(r => ({ note: r.note, target: r.target_document_id })));
  
  if (relations.length > 0) {
    const r = relations[0];
    const sourceId = r.source_document_id;
    const targetId = r.target_document_id;
    
    const targetDoc = await db.collection('documents').findOne({ _id: targetId });
    console.log('Target Doc:', { code: targetDoc.document_code, title: targetDoc.title });
    
    // Get raw text from chunks
    const chunks = await db.collection('document_chunks').find({ document_id: sourceId }).sort({ chunk_index: 1 }).toArray();
    const rawText = chunks.map(c => c.text_content).join('\n\n');
    
    console.log('Raw text sample (first 500 chars):', rawText.substring(0, 500));
    
    // Test Regex
    let matchText = r.note || targetDoc.document_code || targetDoc.title;
    console.log('\n--- Regex Match Test ---');
    console.log('Match Text:', matchText);
    
    matchText = matchText.normalize('NFC');
    let normalizedRaw = rawText.normalize('NFC');
    
    const code = matchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let flexibleCode = code.replace(/-/g, '[-–—]');
    flexibleCode = flexibleCode.replace(/([/.\-,_:])/g, '\\s*$1\\s*');
    flexibleCode = flexibleCode.replace(/\s+/g, '\\s*');
    
    console.log('Regex:', flexibleCode);
    const regex = new RegExp(`(${flexibleCode})`, 'gi');
    
    const matches = normalizedRaw.match(regex);
    console.log('Matches Found:', matches);
  }
  
  await client.close();
}
main().catch(console.error);
