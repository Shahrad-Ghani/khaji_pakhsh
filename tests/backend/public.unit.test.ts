import test from "node:test";
import assert from "node:assert/strict";
import {phoneHref,mediaUrl} from "../../src/server/public/contracts";
import {publicPathFromSegments} from "../../src/server/public/path";
import {pathSchema} from "../../src/server/cms/contracts";
test("sales links normalize Persian digits without allowing unsafe schemes",()=>{
 assert.equal(phoneHref("۰۹۱۲۴۷۱۸۶۵۴"),"tel:09124718654");
 assert.equal(phoneHref("+98 (912) 471-8654"),"tel:+989124718654");
 assert.equal(phoneHref("javascript:alert(1)"),"/contact");
 assert.equal(phoneHref(""),"/contact");
});
test("public routes and managed image URLs stay in dedicated namespaces",()=>{
 for(const path of ["/","/categories/wire-cable","/articles/راهنما","/categories/wire-cable/guide"])assert.equal(pathSchema.safeParse(path).success,true);
 for(const path of ["/admin","/api/public/media/1","//foreign.test","/images/a","/../x","/a?b","/a%2fb"])assert.equal(pathSchema.safeParse(path).success,false);
 assert.equal(mediaUrl("123"),"/api/public/media/123");
});

test("route segments decode Persian once without introducing separators or percent escapes",()=>{
 const slug="راهتمای-خرید-کابل",path="/categories/wire-cable/"+slug;
 assert.equal(publicPathFromSegments(["categories","wire-cable",slug]),path);
 assert.equal(publicPathFromSegments(["categories","wire-cable",encodeURIComponent(slug)]),path);
 assert.equal(publicPathFromSegments(["brands",encodeURIComponent("برند-آزمایشی")]),"/brands/برند-آزمایشی");
 for(const bad of ["","%","%FF","a/b","a%2fb","a%5cb","%252f",encodeURIComponent(encodeURIComponent(slug)),"..","%2e%2e"])assert.equal(publicPathFromSegments(["categories",bad]),null);
 assert.equal(publicPathFromSegments(["admin"]),null);
});
