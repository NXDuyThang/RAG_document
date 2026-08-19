// Create NFD (decomposed) string
let rawText = 'Quyết định số 233/QĐ–BXD'.normalize('NFD');

// User typed NFC (composed) string with hyphen
let matchText = 'Quyết định số 233/QĐ - BXD'.normalize('NFC');

let result = rawText.normalize('NFC');
matchText = matchText.normalize('NFC');

const code = matchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let flexibleCode = code.replace(/\\\-/g, '[-–—]'); // Allow any dash
flexibleCode = flexibleCode.replace(/([/.,_:])/g, '\\s*$1\\s*');
flexibleCode = flexibleCode.replace(/\[-–—\]/g, '\\s*[-–—]\\s*');
flexibleCode = flexibleCode.replace(/\s+/g, '\\s+');

console.log('Regex:', flexibleCode);

const regex = new RegExp(`(${flexibleCode})`, "gi");
result = result.replace(regex, `<link>$1</link>`);

console.log('Result:', result);
