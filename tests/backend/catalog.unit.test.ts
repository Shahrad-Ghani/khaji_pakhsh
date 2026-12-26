import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryCreate, categoryUpdate, brandCreate, slugSchema, suggestSlug, canonicalPath, removeInput, listInput } from "../../src/server/catalog/contracts";
const cat={name:"کابل",slug:"cable",sortOrder:0,parentId:null,mediaId:null,alt:""};
test("initial slugs normalize safely and cannot escape dedicated routes",()=>{
  assert.equal(slugSchema.parse("  CABLE-1  "),"cable-1");assert.equal(canonicalPath("brands","كابل"),"/brands/کابل");
  for(const s of ["../admin","a/b","a%2fb","a?x","a#x","a b","a--b","a\u202eb","https://x","-a","a-"])assert.equal(slugSchema.safeParse(s).success,false);
});
test("strict domain inputs reject unrelated CMS/pricing fields and unsafe identifiers",()=>{
  assert.ok(categoryCreate.safeParse(cat).success);for(const extra of [{description:"old"},{status:"published"},{canonicalPath:"/admin"},{parentId:"9007199254740992"},{sortOrder:-1},{sortOrder:1.2},{name:"  "},{mediaId:"0"}])assert.equal(categoryCreate.safeParse({...cat,...extra}).success,false);
  assert.equal(brandCreate.safeParse(cat).success,false);
  assert.ok(brandCreate.safeParse({name:"برند",nameEn:"Brand",slug:"brand",mediaId:null,alt:"",sortOrder:1}).success);
});
test("media alt contract and version tokens",()=>{
  assert.equal(categoryCreate.safeParse({...cat,mediaId:"1"}).success,false);assert.equal(categoryCreate.safeParse({...cat,alt:"wrong"}).success,false);assert.equal(categoryCreate.safeParse({...cat,mediaId:"1",alt:"تصویر کابل"}).success,true);
  const {slug,...update}=cat;assert.ok(categoryUpdate.safeParse({...update,id:"1",version:"2026-12-22T11:00:00.123456Z"}).success);assert.equal(categoryUpdate.safeParse({...cat,id:"1",version:"2026-12-22T11:00:00.123456Z"}).success,false);
  assert.equal(removeInput.safeParse({id:"1",version:"invalid"}).success,false);assert.equal(listInput.safeParse({q:"",page:10001,mode:"items"}).success,false);
});

import { catalogFeedback } from "../../src/components/admin/catalog/feedback";
test("slug suggestion is optional, predictable, normalizes names and preserves namespace",()=>{
  assert.equal(suggestSlug("  کابل و سیم ۱۲۳  "),"کابل-و-سیم-123");assert.equal(suggestSlug("AC / DC Cable"),"ac-dc-cable");assert.equal(suggestSlug("😀"),"");assert.equal(slugSchema.safeParse("test/example").success,false);assert.equal(slugSchema.safeParse("random-abc123").success,true);
  assert.equal(canonicalPath("categories","same-key"),"/categories/same-key");assert.equal(canonicalPath("brands","same-key"),"/brands/same-key");
});
test("public feedback only maps safe controlled reasons to specific fields or global actions",()=>{
  const duplicate=catalogFeedback("brands","CONFLICT",[{path:"slug",code:"slug_taken"}]);assert.match(duplicate.fields.slug??"",/از قبل ثبت/);assert.notEqual(duplicate.message,duplicate.fields.slug);
  const cycle=catalogFeedback("categories","CONFLICT",[{path:"parentId",code:"parent_cycle"}]);assert.match(cycle.fields.parentId??"",/چرخه/);
  const stale=catalogFeedback("categories","CONFLICT",[{path:"version",code:"stale_version"}]);assert.match(stale.message,/آخرین نسخه/);assert.deepEqual(stale.fields,{});
  const invalid=catalogFeedback("categories","VALIDATION_FAILED",[{path:"slug",code:"custom"},{path:"name",code:"too_small"}]);assert.match(invalid.fields.slug??"",/wire-cable/);assert.match(invalid.fields.name??"",/نام را وارد/);
  assert.match(catalogFeedback("categories","CONFLICT",[{path:"id",code:"delete_children"}]).message,/زیردسته/);
  assert.ok(!JSON.stringify(catalogFeedback("brands","CONFLICT",[{path:"id",code:"SELECT secret"}])).includes("SELECT secret"));
});
