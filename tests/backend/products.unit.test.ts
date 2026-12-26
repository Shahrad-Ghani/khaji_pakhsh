import {test} from "node:test";
import assert from "node:assert/strict";
import {create,edit,money,status} from "../../src/server/products/contracts";
const base={name:"کابل",unit:"متر",category:"1",brand:null,extra:["2"]};
const ref={id:"1",version:"b".repeat(64)};
test("Persian, Arabic and grouped amounts remain exact positive decimal strings",()=>{
 assert.equal(money.parse("۲٬۰۰۰٬۰۰۰"),"2000000");
 assert.equal(money.parse("٢٥"),"25");
 for(const v of ["0","-4","1.5","3e2","1,23","9007199254740992",5])assert.equal(money.safeParse(v).success,false);
});
test("manual product contracts separate creation, unit replacement and activation",()=>{
 assert.ok(create.safeParse(base).success);
 assert.ok(edit.safeParse({...base,...ref,replacement:"200"}).success);
 for(const patch of [{extra:["1"]},{extra:["2","2"]},{category:"0"},{unit:" "},{active:true},{code:"KHJ-1"},{slug:"a"},{replacement:"200"}])assert.equal(create.safeParse({...base,...patch}).success,false);
 assert.equal(edit.safeParse({...base,...ref,initial:"300"}).success,false);
});
test("batch status rejects duplicate, stale-shaped and oversized selections",()=>{
 assert.ok(status.safeParse({active:true,items:[ref]}).success);
 for(const items of [[],[ref,ref],[{...ref,version:"bad"}],Array.from({length:26},(_,i)=>({...ref,id:String(i+1)}))])assert.equal(status.safeParse({active:true,items}).success,false);
});
