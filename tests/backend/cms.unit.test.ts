import {test} from "node:test";
import assert from "node:assert/strict";
import {body,validateLayout,proposePath,seo,emptySeo,pathSchema,block,filter,placement,navItem} from "../../src/server/cms/contracts";
import {initialBody} from "../../src/server/cms/templates";
test("home/category/brand/contact fixed templates reject reordering, extra section and wrong slot counts",()=>{
 for(const t of ["home","category","brand","contact"] as const){
 const b=initialBody(t,t,t==="home"?"home":t==="contact"?"contact":"sample",null,null,{category:"1"});
 assert.ok(body.safeParse(b).success);validateLayout(t,b);
 assert.throws(()=>validateLayout(t,{...b,blocks:[...b.blocks].reverse()}));
 }
 const h=initialBody("home","home","home",null,null);assert.throws(()=>validateLayout("home",h,true));
});
test("three editable block types, strict no embedded price or HTML node, media/filter key bijection",()=>{
 const b=initialBody("article","مقاله","guide",null,null);
 assert.throws(()=>validateLayout("article",{...b,filters:{bad:{category:null,brand:null,descendants:false}}}));
 assert.equal(block.safeParse({id:"test",schemaVersion:1,type:"price_table",title:"test",amount:123}).success,false);
 assert.equal(block.safeParse({id:"test",schemaVersion:1,type:"html",html:"<script>"}).success,false);
 assert.equal(filter.safeParse({category:null,brand:null,descendants:true}).success,false);
 assert.equal(placement.safeParse({mediaId:"1",alt:"",decorative:false}).success,false);
});
test("path namespaces, nested article, no executable URLs or dashboard path",()=>{
 assert.equal(proposePath("article","guide","/categories/wire-cable"),"/categories/wire-cable/guide");
 for(const v of ["//evil.test","/admin/secret","/api/admin","/internal/x","/a/../b","/x?y","/x#y"])assert.equal(pathSchema.safeParse(v).success,false);
 assert.equal(seo.safeParse({...emptySeo,canonical:"javascript:alert(1)"}).success,false);
 assert.equal(navItem.safeParse({menu:"header",label:"test",parent:null,target:null,external:"https://example.test",anchor:"x",order:0,visible:true}).success,false);
});
