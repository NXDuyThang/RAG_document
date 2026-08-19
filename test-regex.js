async function run() {
  const login = await fetch('http://localhost:4000/api/v1/auth/login', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({username: 'admin', password: 'password123'})
  });
  const loginData = await login.json();
  if(!loginData.data) {
     console.log('Login failed:', loginData);
     return;
  }
  const token = loginData.data.access_token;
  
  const docsRes = await fetch('http://localhost:4000/api/v1/documents?limit=50', {
    headers: {'Authorization': 'Bearer ' + token}
  });
  const docsData = await docsRes.json();
  const docs = docsData.data || [];
  
  for(const d of docs) {
    const relRes = await fetch('http://localhost:4000/api/v1/documents/' + d.id + '/relations', {
      headers: {'Authorization': 'Bearer ' + token}
    });
    const relData = await relRes.json();
    if (relData.data && relData.data.length > 0) {
       console.log('Found document with relations:', d.id);
       
       const textRes = await fetch('http://localhost:4000/api/v1/documents/' + d.id + '/text', {
         headers: {'Authorization': 'Bearer ' + token}
       });
       const textData = await textRes.json();
       const rawText = textData.data.text;
       
       for(const {relation, targetDocument} of relData.data) {
         let matchText = relation.note || targetDocument.document_code || targetDocument.title;
         console.log('Relation matchText:', matchText);
         
         const code = matchText.normalize('NFC').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
         let flexibleCode = code.replace(/([/.,_:])/g, '\\s*$1\\s*');
         flexibleCode = flexibleCode.replace(/-/g, '\\s*[-–—]\\s*');
         flexibleCode = flexibleCode.replace(/\s+/g, '\\s*');
         
         const regex = new RegExp('(' + flexibleCode + ')', 'gi');
         console.log('Regex:', regex);
         
         const matches = rawText.normalize('NFC').match(regex);
         console.log('Matches:', matches ? matches.length : 0);
         if(matches) console.log('Match strings:', matches);
       }
       break;
    }
  }
}
run();
