import test from "node:test";
import assert from "node:assert/strict";
import {aparatId,formatStyle} from "../../src/components/editor/format";
import {doc,block,siteActions} from "../../src/server/cms/contracts";
import {workbook,csv} from "../../src/server/pricing/write-xlsx";
import {readSheet} from "../../src/server/pricing/xlsx";
import {userAction,auditQuery} from "../../src/server/system/contracts";
test("P11 formatting is bounded, legacy text remains valid, arbitrary styles and unsafe links rejected",()=>{
 const run={text:"متن فارسی",bold:true,italic:false,underline:false,link:""};
 assert.ok(doc.safeParse([{kind:"p",runs:[run]}]).success);
 assert.ok(doc.safeParse([{kind:"ul",direction:"rtl",align:"center",runs:[{...run,font:"mono",size:"large",color:"gold"}]}]).success);
 assert.equal(formatStyle({size:"large"}).fontSize,"20px");
 assert.equal(doc.safeParse([{kind:"p",runs:[{...run,font:"url(evil)"}]}]).success,false);
 assert.equal(doc.safeParse([{kind:"p",runs:[{...run,link:"javascript:alert(1)"}]}]).success,false);
});
test("P11 Aparat only and flexible controlled blocks",()=>{
 assert.equal(aparatId("https://www.aparat.com/v/abc123?foo=1"),"abc123");
 for(const u of ["http://aparat.com/v/x","https://aparat.com.evil.test/v/x","https://aparat.com@evil.test/v/x","https://aparat.com/v/../x"])assert.equal(aparatId(u),null);
 assert.ok(block.safeParse({id:"video-1",type:"video",schemaVersion:1,title:"ویدئو",aparatId:"abc"}).success);
 assert.equal(block.safeParse({id:"link-1",type:"link_card",schemaVersion:1,title:"پیوند",description:"",href:"javascript:alert(1)"}).success,false);
});
test("P11 populated price XLSX is readable, informational cells ignored, empty amounts skip",()=>{
 const rows=[["product_code","amount_toman","product_name","sale_unit","current_amount_toman"],["P0001","12000","کابل","متر","10000"],["P0002","","بدون قیمت","عدد",""]];
 const result=readSheet(workbook(rows),"price_update");assert.equal(result.length,1);assert.deepEqual(result[0].cells,["P0001","12000","کابل"]);
 assert.ok(csv([["=1+1"]]).includes("'=1+1"));assert.ok(csv([["کابل"]]).startsWith("\uFEFF"));
});
test("P11 system inputs reject short passwords, extra fields and uncontrolled roles",()=>{
 const valid={action:"create",name:"مدیر تست",email:"test@example.test",password:"temporary-long-password",roles:["price_manager"]};
 assert.ok(userAction.safeParse(valid).success);
 assert.equal(userAction.safeParse({...valid,password:"123"}).success,false);
 assert.equal(userAction.safeParse({...valid,roles:["root"]}).success,false);
 assert.equal(userAction.safeParse({...valid,isSuper:true}).success,false);
 assert.ok(auditQuery.safeParse({from:"2026-12-01"}).success);
 assert.ok(siteActions.safeParse({action:"navMove",id:"1",menu:"header",direction:"up",version:"abc"}).success);
});
