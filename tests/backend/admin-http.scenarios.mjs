import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import argon2 from "argon2";

/** Real HTTP scenarios, only on a disposable migrated V1.2 DB. */
export async function runAdminHttpScenarios({ origin, client, database }) {
  assert.match(database, /^khaji_admin_p7_[a-f0-9]{12}$/);
  assert.equal((await client.query("SELECT current_database() AS name")).rows[0].name, database);
  const password = "Disposable-P7-" + randomUUID();
  const accounts = {};
  async function seed(key, role) {
    const email = "p7-" + key + "@example.test";
    const user = await client.query("INSERT INTO public.admin_users(email,display_name,is_active) VALUES($1,$2,true) RETURNING id::text", [email, "P7 " + key]);
    const id = user.rows[0].id;
    const hash = await argon2.hash(password, { type: argon2.argon2id, memoryCost: 65536, timeCost:3, parallelism:1 });
    await client.query("INSERT INTO public.auth_accounts(account_id,provider_id,user_id,password) VALUES($1,'credential',$2,$3)", [id,id,hash]);
    if (role) await client.query("INSERT INTO public.admin_user_roles(admin_user_id,role_id) SELECT $1,id FROM public.roles WHERE code=$2", [id,role]);
    accounts[key] = {email,id,role};
  }
  await seed("super", "super_admin");
  await seed("catalog", "catalog_manager");
  await seed("norole", null);
  const marker = "synthetic-private-audit-marker-" + randomUUID();
  await client.query("INSERT INTO public.audit_logs(actor_type,actor_user_id,entity_type,action,after_data) VALUES('admin',$1,'setting','p7.synthetic.audit',$2::jsonb)",[accounts.super.id,JSON.stringify({private_marker:marker})]);
  const get = (path, cookie) => fetch(origin + path, { redirect:"manual", headers: cookie ? {cookie} : {}, cache:"no-store", signal:AbortSignal.timeout(60000) });
  const post = (path, body, cookie, requestOrigin=origin) => fetch(origin+path, {
    method:"POST", redirect:"manual", headers:{"content-type":"application/json",origin:requestOrigin,...(cookie?{cookie}:{})}, body:JSON.stringify(body), signal:AbortSignal.timeout(60000),
  });
  async function redirectTo(response, pathname) {
    assert.equal(response.status,307, "Expected redirect to " + pathname);
    assert.equal(new URL(response.headers.get("location"), origin).pathname,pathname);
    await response.text();
  }
  async function login(key) {
    const response=await post("/api/auth/sign-in/email",{email:accounts[key].email,password});
    assert.equal(response.status,200,"Synthetic real HTTP login");
    const cookies=response.headers.getSetCookie().map(s=>s.split(";",1)[0]);
    assert.ok(cookies.length);
    await response.text();
    return cookies.join("; ");
  }
  function noStore(response) {
    assert.match(response.headers.get("cache-control")??"",/no-store/);
  }

  await redirectTo(await get("/admin"),"/admin/login");
  await redirectTo(await get("/admin/dev-mode"),"/admin/login");
  await redirectTo(await get("/admin/products"),"/admin/login");
  const loginPage=await get("/admin/login");
  assert.equal(loginPage.status,200); noStore(loginPage);
  const loginHtml=await loginPage.text();
  assert.match(loginHtml,/ورود مدیران/);
  console.log("PASS protected admin routes redirect anonymous users; login page serves HTTP");

  const superCookie=await login("super");
  const superDashboard=await get("/admin",superCookie);
  assert.equal(superDashboard.status,200); noStore(superDashboard);
  const superHtml=await superDashboard.text();
  assert.match(superHtml,/P7 super/);
  assert.match(superHtml,/فعال بدون قیمت/);
  assert.match(superHtml,/آخرین فعالیت‌ها/);
  assert.match(superHtml,/p7\.synthetic\.audit/);
  assert.ok(!superHtml.includes(marker),"Audit snapshot not serialized");
  assert.match(superHtml,/href="\/admin\/users"/);
  for (const pair of superCookie.split("; ")) {
    const token=pair.slice(pair.indexOf("=")+1);
    if(token.length>20) { assert.ok(!superHtml.includes(token),"Session cookie not serialized in HTML"); assert.ok(!superHtml.includes(decodeURIComponent(token)),"Decoded session cookie not serialized in HTML"); }
  }
  const flight = await fetch(origin+"/admin",{redirect:"manual",headers:{cookie:superCookie,RSC:"1"},signal:AbortSignal.timeout(60000)});
  assert.equal(flight.status,200);noStore(flight);
  const flightText=await flight.text();
  for(const pair of superCookie.split("; ")){const token=pair.slice(pair.indexOf("=")+1);if(token.length>20)assert.ok(!flightText.includes(token)&&!flightText.includes(decodeURIComponent(token)),"Cookie not serialized in RSC");}
  assert.ok(!flightText.includes(marker),"Audit snapshots excluded from RSC");
  await redirectTo(await get("/admin/login",superCookie),"/admin");
  console.log("PASS real session, dashboard, permitted menu and no session token in HTML");

  const catalogCookie=await login("catalog");
  const catalog=await get("/admin",catalogCookie);
  assert.equal(catalog.status,200);
  const catalogHtml=await catalog.text();
  assert.match(catalogHtml,/href="\/admin\/products"/);
  assert.doesNotMatch(catalogHtml,/href="\/admin\/(prices|audit|users)"/);
  assert.doesNotMatch(catalogHtml,/فعال بدون قیمت|آخرین فعالیت‌ها|p7\.synthetic\.audit/);
  const product=await get("/admin/products",catalogCookie);
  assert.equal(product.status,200); assert.match(await product.text(),/در انتظار توسعه/);
  const forbidden=await get("/admin/prices",catalogCookie);
  assert.equal(forbidden.status,404);
  await forbidden.text();
  console.log("PASS permission-filtered navigation, metrics and direct-route denial");

  const noRoleCookie=await login("norole");
  await redirectTo(await get("/admin",noRoleCookie),"/admin/access-denied");
  const denied=await get("/admin/access-denied",noRoleCookie);
  assert.equal(denied.status,200); assert.match(await denied.text(),/دسترسی به پنل مجاز نیست/);
  console.log("PASS authenticated account without role denied without redirect loop");

  await client.query("DELETE FROM public.admin_user_roles WHERE admin_user_id=$1",[accounts.catalog.id]);
  await redirectTo(await get("/admin/products",catalogCookie),"/admin/access-denied");
  await client.query("INSERT INTO public.admin_user_roles(admin_user_id,role_id) SELECT $1,id FROM public.roles WHERE code='catalog_manager'",[accounts.catalog.id]);
  await client.query("UPDATE public.admin_users SET is_active=false WHERE id=$1",[accounts.catalog.id]);
  await redirectTo(await get("/admin",catalogCookie),"/admin/login");
  console.log("PASS live role revocation and disabled account enforced on next HTTP request");

  const rejectedLogout=await post("/api/auth/sign-out",{},superCookie,"https://foreign.example");
  assert.ok(rejectedLogout.status>=400 && rejectedLogout.status<500);
  await rejectedLogout.text();
  const stillValid=await get("/admin",superCookie);
  assert.equal(stillValid.status,200); await stillValid.text();
  const logout=await post("/api/auth/sign-out",{},superCookie);
  assert.equal(logout.status,200); await logout.text();
  await redirectTo(await get("/admin",superCookie),"/admin/login");
  const newCookie=await login("super");
  await client.query("UPDATE public.auth_sessions SET last_activity_at=clock_timestamp()-interval '31 minutes' WHERE user_id=$1",[accounts.super.id]);
  await redirectTo(await get("/admin",newCookie),"/admin/login");
  console.log("PASS logout revocation, foreign-origin logout denial and idle expiry over HTTP");
}
