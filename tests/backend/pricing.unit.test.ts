import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readSheet,MAX_FILE} from "../../src/server/pricing/xlsx";
import {manual,upload} from "../../src/server/pricing/contracts";
const data=JSON.parse(readFileSync(new URL("./pricing-fixtures.json",import.meta.url),"utf8")) as Record<string,string>;
const bytes=(key:string)=>Buffer.from(data[key],"base64");
test("real workbook with inline strings and row-local optional unit/price",()=>{
 assert.deepEqual(readSheet(bytes("create"),"product_create"),[{number:2,cells:["اکسل تست یک","125000","حلقه"]},{number:3,cells:["اکسل تست دو","",""]}]);
});
test("shared-string Excel workbook preserves exact codes and decimal strings",()=>{
 assert.deepEqual(readSheet(bytes("prices"),"price_update").map(r=>r.cells),[["KHJ-1","310000",""],["KHJ-2","420000",""]]);
});
test("rejects formulas, multiple sheets, wrong headers, oversize and disguised file",()=>{
 for(const key of ["formula","multi"])assert.throws(()=>readSheet(bytes(key),"product_create"));
 for(const key of ["tooMany","badHeaders"])assert.throws(()=>readSheet(bytes(key),"price_update"));
 assert.throws(()=>readSheet(Buffer.from("product_code,amount_toman\nKHJ-1,3000"),"price_update"));
 assert.throws(()=>readSheet(Buffer.alloc(MAX_FILE+1),"product_create"));
 const corrupted=bytes("create");corrupted[60]^=0xff;assert.throws(()=>readSheet(corrupted,"product_create"));
});
test("manual and import inputs strict, positive amounts and explicit clear",()=>{
 const ref={id:"1",version:"a".repeat(64)};
 assert.equal(manual.parse({...ref,amount:"۳۰۰٬۰۰۰"}).amount,"300000");
 assert.equal(manual.parse({...ref,amount:null}).amount,null);
 for(const amount of ["0","-1","1.5","9007199254740992"])assert.equal(manual.safeParse({...ref,amount}).success,false);
 assert.equal(upload.safeParse({mode:"price_update",file:"AA==",unit:"عدد"}).success,false);
});
