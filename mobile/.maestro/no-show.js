// Runs on the computer, not the phone: staff (shelter1) marks the guest a no-show.
// Needs ANON (local anon key) passed with: maestro test -e ANON=... <flow>
const base = "http://127.0.0.1:55421";
const h = { apikey: ANON, "Content-Type": "application/json" };
const login = json(http.post(`${base}/auth/v1/token?grant_type=password`, {
  headers: h,
  body: JSON.stringify({ email: "shelter1@safestay.demo", password: "demo1234" }),
}).body);
const auth = { ...h, Authorization: `Bearer ${login.access_token}` };
const rows = json(http.get(`${base}/rest/v1/reservations?select=id&status=eq.held&guest_name=eq.${GUEST}`, { headers: auth }).body);
const res = http.post(`${base}/rest/v1/rpc/mark_no_show`, { headers: auth, body: JSON.stringify({ p_id: rows[0].id }) });
if (res.status >= 300) throw new Error(`mark_no_show failed: ${res.status} ${res.body}`);
