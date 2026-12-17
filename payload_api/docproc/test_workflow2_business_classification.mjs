import { createHash } from 'node:crypto';
const base = process.env.BASE_URL || 'http://127.0.0.1:8787';
let cookie='';
async function api(path, opts={}){
  const headers={...(opts.headers||{})};
  if(cookie) headers.Cookie=cookie;
  if(opts.body && !headers['content-type']) headers['content-type']='application/json';
  const res = await fetch(base+path,{...opts,headers});
  const ct=res.headers.get('content-type')||'';
  const body = ct.includes('application/json')? await res.json().catch(()=>null): await res.text().catch(()=>null);
  const sc=res.headers.get('set-cookie'); if(sc) cookie=sc.split(';')[0];
  return {status:res.status, body};
}
async function uploadText(name, text, mime='text/plain'){
  return api('/v1/files/upload',{method:'POST', body: JSON.stringify({name,mimeType:mime,contentBase64:Buffer.from(text,'utf8').toString('base64')})});
}
async function waitFile(id, timeoutMs=180000){
  const start=Date.now();
  while(Date.now()-start < timeoutMs){
    const r = await api('/v1/files/'+encodeURIComponent(id));
    const f = r.body?.file;
    const s = f?.processing?.status;
    if (s === 'succeeded' || s === 'failed' || s === 'unsupported' || s === 'not_processed') return r;
    await new Promise(res=>setTimeout(res, 500));
  }
  return api('/v1/files/'+encodeURIComponent(id));
}
function ok(name, cond, extra=''){ console.log((cond?'PASS':'FAIL') + ' ' + name + (extra? ' :: '+extra:'')); return cond; }
async function main(){
  let pass=0, fail=0;
  const t=(n,c,e)=>{ if(ok(n,c,e)) pass++; else fail++; };
  const login = await api('/v1/auth/dev-session',{method:'POST',body:JSON.stringify({email:'wf2biz@example.com',name:'WF2 Biz'})});
  t('dev login', login.status===200, 'status='+login.status);

  const inv = await uploadText('invoice.txt', 'TAX INVOICE\nInvoice Number: INV-2026-001\nDate: 2026-12-01\nSeller: Acme LLC\nBuyer: Beta Ltd\nItem Consulting Qty 2 Unit Price 500 Amount 1000\nSubtotal 1000\nVAT 5% 50\nTotal Amount Due 1050\nPayment terms Net 30');
  t('upload invoice txt', inv.status===201, 'status='+inv.status);
  const invDet = await waitFile(inv.body?.file?.id);
  const invF = invDet.body?.file;
  t('invoice businessClassification present', !!invF?.businessClassification, 'label='+(invF?.businessClassification?.label)+' reason='+(invF?.businessClassification?.fallbackReason||''));
  t('invoice label=invoice', invF?.businessClassification?.label==='invoice', 'score='+(invF?.businessClassification?.confidenceScore));
  t('invoice technical detection preserved', invF?.classification==='text' && invF?.detection?.classification==='text', 'cls='+(invF?.classification)+' det='+(invF?.detection?.classification));
  t('invoice processing succeeded', invF?.processing?.status==='succeeded', 'status='+(invF?.processing?.status));
  t('invoice has evidence chunks', (invF?.businessClassification?.evidence?.chunkCount||0) >= 1, 'chunks='+(invF?.businessClassification?.evidence?.chunkCount));

  const detail = await api('/v1/files/'+encodeURIComponent(invF?.id||''));
  t('detail has businessClassification', detail.body?.file?.businessClassification?.label==='invoice', 'label='+(detail.body?.file?.businessClassification?.label));
  t('detail keeps detection', detail.body?.file?.detection?.classification==='text');

  const amb = await uploadText('ambiguous.txt', 'Invoice 123 total due 500. Account statement opening balance 1000 closing balance 800 debit credit transaction date. Please see attached ledger and audit report notes.');
  const ambF = (await waitFile(amb.body?.file?.id)).body?.file;
  t('ambiguous fallback unknown', ambF?.businessClassification?.label==='unknown', 'label='+(ambF?.businessClassification?.label)+' reason='+(ambF?.businessClassification?.fallbackReason)+' score='+(ambF?.businessClassification?.confidenceScore));
  t('ambiguous still processed (not blocked by classification)', ambF?.processing?.status==='succeeded', 'status='+(ambF?.processing?.status));

  const unrel = await uploadText('recipe.txt', 'Chocolate cake recipe. Preheat oven to 180C. Mix flour, sugar, eggs and butter. Bake 30 minutes.');
  const unrelF = (await waitFile(unrel.body?.file?.id)).body?.file;
  t('unrelated unknown insufficient_confidence', unrelF?.businessClassification?.label==='unknown' && unrelF?.businessClassification?.fallbackReason==='insufficient_confidence', 'label='+(unrelF?.businessClassification?.label)+' reason='+(unrelF?.businessClassification?.fallbackReason));

  const jsonText = 'Invoice document. Invoice number INV-2026-055. Invoice date 2026-12-01. Seller Acme LLC. Buyer Beta Ltd. Line item: Consulting services quantity 2 unit price 500 amount 1000. Subtotal 1000. Tax 50. Total amount due 1050 USD. Payment terms Net 30.';
  const json = await uploadText('invoice.json', JSON.stringify({document_text: jsonText, metadata:{source:'test'}}), 'application/json');
  const jsonF = (await waitFile(json.body?.file?.id)).body?.file;
  t('json businessClassification present', !!jsonF?.businessClassification && typeof jsonF?.businessClassification?.label==='string', 'label='+(jsonF?.businessClassification?.label)+' score='+(jsonF?.businessClassification?.confidenceScore)+' reason='+(jsonF?.businessClassification?.fallbackReason||''));
  t('json technical detection json', jsonF?.classification==='json');
  t('json processing succeeded', jsonF?.processing?.status==='succeeded', 'status='+(jsonF?.processing?.status));

  const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n4 0 obj\n<< /Length 120 >>\nstream\nBT /F1 12 Tf 20 100 Td (INVOICE INV-1 Total Amount Due 100 Payment Terms Net 30 Seller A Buyer B) Tj ET\nendstream\nendobj\n5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\nxref\n0 6\n0000000000 65535 f \n0000000010 00000 n \n0000000060 00000 n \n0000000117 00000 n \n0000000240 00000 n \n0000000412 00000 n \ntrailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n481\n%%EOF\n');
  const upPdf = await api('/v1/files/upload',{method:'POST',body:JSON.stringify({name:'inv.pdf',mimeType:'application/pdf',contentBase64:pdf.toString('base64')})});
  t('upload pdf', upPdf.status===201, 'status='+upPdf.status);
  const pdfF = (await waitFile(upPdf.body?.file?.id)).body?.file;
  t('pdf technical digital_pdf', pdfF?.classification==='digital_pdf', 'cls='+(pdfF?.classification));
  t('pdf has businessClassification field', pdfF && Object.prototype.hasOwnProperty.call(pdfF,'businessClassification'), 'bc='+JSON.stringify(pdfF?.businessClassification));
  t('pdf processing succeeded', pdfF?.processing?.status==='succeeded', 'status='+(pdfF?.processing?.status));

  const fill = await api('/v1/files/'+encodeURIComponent(pdfF?.id||'')+'/fill',{method:'POST',body:JSON.stringify({values:{a:'b'}})});
  t('fill copy created', fill.status===201, 'status='+fill.status);
  const fillF = fill.body?.file;
  t('fill-copy has businessClassification', fillF && Object.prototype.hasOwnProperty.call(fillF,'businessClassification'), 'bc='+JSON.stringify(fillF?.businessClassification));
  t('fill-copy technical detection preserved', fillF?.classification==='digital_pdf' && fillF?.detection?.classification==='digital_pdf', 'cls='+(fillF?.classification));
  t('fill-copy processing neutral', fillF?.processing?.status==='not_processed' && fillF?.processing?.reason==='filled_copy_not_processed', 'status='+(fillF?.processing?.status)+' reason='+(fillF?.processing?.reason));

  function makeValidScannedPdf() {
    const b64 = (process.env.SCANNED_PDF_FIXTURE_B64 || "").trim();
    if (b64) return Buffer.from(b64, "base64");
    // Valid scanned-like PDF (image XObject, no text layer) — tiny fallback.
    const img = "q 200 0 0 200 72 500 cm /Im1 Do Q";
    const objects = [
      "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
      "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
      "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
      "4 0 obj\n<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length 3 >>\nstream\n\xff\x00\x00\nendstream\nendobj\n",
      `5 0 obj\n<< /Length ${Buffer.byteLength(img,"utf8")} >>\nstream\n${img}\nendstream\nendobj\n`,
    ];
    let pdf = "%PDF-1.4\n"; const offs=[0];
    for (const o of objects){ offs.push(Buffer.byteLength(pdf,"binary")); pdf+=o; }
    const xref = Buffer.byteLength(pdf,"binary");
    pdf += `xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
    for (let i=1;i<offs.length;i++) pdf += `${String(offs[i]).padStart(10,"0")} 00000 n \n`;
    pdf += `trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Buffer.from(pdf,"binary");
  }
  const scanned = makeValidScannedPdf();
  const upScan = await api('/v1/files/upload',{method:'POST',body:JSON.stringify({name:'scan.pdf',mimeType:'application/pdf',contentBase64:scanned.toString('base64')})});
  const scanF = (await waitFile(upScan.body?.file?.id)).body?.file;
  t('scanned pdf upload accepted (file stored)', upScan.status===201 && !!scanF?.id, 'status='+upScan.status);
  t('scanned pdf detected', scanF?.classification==='scanned_pdf');
  const scanErr = String(scanF?.processing?.error||'');
  const ocrConfigured = scanF?.processing?.status==='succeeded' || !/paddleocr_vl_not_configured|paddleocr_vl_token_missing/.test(scanErr);
  if (ocrConfigured) {
    t('scanned pdf processed via PaddleOCR-VL', scanF?.processing?.status==='succeeded', 'status='+(scanF?.processing?.status)+' err='+(scanF?.processing?.error)+' ocr='+JSON.stringify(scanF?.processing?.ocr||null));
    t('scanned pdf businessClassification present post-OCR', !!scanF?.businessClassification && typeof scanF.businessClassification.label === 'string', 'bc='+JSON.stringify(scanF?.businessClassification));
  } else {
    t('scanned pdf OCR missing-config fails clearly', scanF?.processing?.status==='failed' && /paddleocr_vl_not_configured|paddleocr_vl_token_missing/.test(scanErr), 'status='+(scanF?.processing?.status)+' err='+(scanF?.processing?.error));
    t('scanned pdf businessClassification unknown when OCR unavailable', scanF?.businessClassification?.label==='unknown', 'bc='+JSON.stringify(scanF?.businessClassification));
  }

  console.log('\n' + pass + '/' + (pass+fail) + ' PASS');
  if(fail>0) process.exit(1);
}
main().catch(e=>{ console.error(e); process.exit(1); });
