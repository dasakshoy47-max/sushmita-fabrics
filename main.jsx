
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  onAuthStateChanged,
  signOut
} from "firebase/auth";

import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where
} from "firebase/firestore";

import { auth, db } from "./firebase";
import "./style.css";

const taka = n =>
  "৳" + Number(n || 0).toLocaleString("en-BD");

const today = () =>
  new Date().toISOString().slice(0, 10);

function App() {
  const [user, Suser] = useState(null);
  const [profile, Sp] = useState(null);
  const [phone, Sphone] = useState("+880");
  const [otp, Sotp] = useState("");
  const [confirm, Sc] = useState(null);
  const [msg, Sm] = useState("");
  const [page, Spage] = useState("home");
  const [sales, Ssales] = useState([]);
  const [pending, Spending] = useState([]);

  // লগইন ও Firestore Profile পরীক্ষা
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async u => {
      Suser(u);

      if (!u) {
        Sp(null);
        return;
      }

      try {
        const s = await getDoc(doc(db, "users", u.uid));

        if (s.exists()) {
          Sp(s.data());
          Sm("অ্যাকাউন্ট পাওয়া গেছে");
        } else {
          Sp(null);
          Sm(
            "এই UID-এর Firestore ডকুমেন্ট পাওয়া যায়নি: " +
            u.uid
          );
        }
      } catch (error) {
        Sp(null);
        Sm(
          "Firestore Error: " +
          error.code +
          " | " +
          error.message
        );
      }
    });

    return () => unsub();
  }, []);

  // বিক্রি ও Pending তথ্য
  useEffect(() => {
    if (!user || !profile) return;

    const a = onSnapshot(
      collection(db, "sales"),
      s => Ssales(
        s.docs.map(d => ({
          id: d.id,
          ...d.data()
        }))
      ),
      error => Sm("Sales Error: " + error.message)
    );

    const b = onSnapshot(
      query(
        collection(db, "transactions"),
        where("status", "==", "pending")
      ),
      s => Spending(
        s.docs.map(d => ({
          id: d.id,
          ...d.data()
        }))
      ),
      error => Sm("Pending Error: " + error.message)
    );

    return () => {
      a();
      b();
    };
  }, [user, profile]);

  const owner = profile?.role === "owner";
  const active = profile?.active === true;

  // OTP পাঠানো ও reCAPTCHA নিয়ন্ত্রণ
  async function send(e) {
    e.preventDefault();

    try {
      Sm("reCAPTCHA প্রস্তুত হচ্ছে...");

      // ফোন নম্বর যাচাই
      const cleanPhone = phone.trim().replace(/\s/g, "");

      if (!/^\+8801[3-9]\d{8}$/.test(cleanPhone)) {
        Sm("সঠিক বাংলাদেশি মোবাইল নম্বর দিন। উদাহরণ: +8801812345678");
        return;
      }

      // reCAPTCHA একবারই তৈরি হবে
      if (!window.rv) {
        window.rv = new RecaptchaVerifier(
          auth,
          "captcha",
          {
            size: "normal",
            callback: () => {
              Sm("নম্বর যাচাই হয়েছে। OTP পাঠানো হচ্ছে...");
            },
            "expired-callback": () => {
              Sm("reCAPTCHA মেয়াদ শেষ। আবার যাচাই করুন।");
            }
          }
        );

        window.rvWidgetId = await window.rv.render();
      }

      // OTP পাঠানো
      const result = await signInWithPhoneNumber(
        auth,
        cleanPhone,
        window.rv
      );

      Sc(result);
      Sm("OTP পাঠানো হয়েছে। SMS দেখুন।");

    } catch (x) {
      Sm(
        "OTP Error: " +
        (x.code || "unknown") +
        " | " +
        x.message
      );

      // ব্যর্থ হলে বিদ্যমান reCAPTCHA reset
      if (
        window.rvWidgetId !== undefined &&
        window.grecaptcha
      ) {
        try {
          window.grecaptcha.reset(window.rvWidgetId);
        } catch (error) {
          console.log("reCAPTCHA reset error:", error);
        }
      }
    }
  }

  // OTP যাচাই
  async function verify(e) {
    e.preventDefault();

    try {
      if (!confirm) {
        Sm("আগে OTP পাঠান।");
        return;
      }

      await confirm.confirm(otp.trim());

      Sm("লগইন সফল হয়েছে");

    } catch (x) {
      Sm(
        "OTP ভুল হয়েছে: " +
        (x.code || "unknown") +
        " | " +
        x.message
      );
    }
  }

  // বিক্রি
  async function sale(e) {
    e.preventDefault();

    try {
      const f = new FormData(e.currentTarget);
      const amount = +f.get("amount");
      const customer = f.get("customer");

      if (amount <= 0) return;

      await addDoc(collection(db, "sales"), {
        date: f.get("date"),
        amount,
        customer,
        employeeUid: user.uid,
        employeeName: profile.name || user.phoneNumber,
        createdAt: serverTimestamp()
      });

      if (f.get("due") === "yes") {
        await addDoc(collection(db, "transactions"), {
          type: "due",
          date: f.get("date"),
          amount,
          customer,
          paidAmount: 0,
          status: "unpaid",
          employeeUid: user.uid,
          employeeName: profile.name || user.phoneNumber,
          createdAt: serverTimestamp()
        });
      }

      e.currentTarget.reset();
      Sm("বিক্রি সংরক্ষিত হয়েছে");

    } catch (error) {
      Sm("বিক্রি Error: " + error.message);
    }
  }

  // ক্রয়
  async function purchase(e) {
    e.preventDefault();

    try {
      const f = new FormData(e.currentTarget);

      await addDoc(collection(db, "purchases"), {
        date: f.get("date"),
        supplier: f.get("supplier"),
        item: f.get("item"),
        amount: +f.get("amount"),
        employeeUid: user.uid,
        employeeName: profile.name || user.phoneNumber,
        createdAt: serverTimestamp()
      });

      e.currentTarget.reset();
      Sm("ক্রয় সংরক্ষিত হয়েছে");

    } catch (error) {
      Sm("ক্রয় Error: " + error.message);
    }
  }

  // বাকি টাকা জমার অনুরোধ
  async function collect(e) {
    e.preventDefault();

    try {
      const f = new FormData(e.currentTarget);

      await addDoc(collection(db, "transactions"), {
        type: "collection_request",
        date: f.get("date"),
        customer: f.get("customer"),
        amount: +f.get("amount"),
        status: "pending",
        employeeUid: user.uid,
        employeeName: profile.name || user.phoneNumber,
        createdAt: serverTimestamp()
      });

      e.currentTarget.reset();
      Sm("Pending জমার অনুরোধ তৈরি হয়েছে");

    } catch (error) {
      Sm("জমার Error: " + error.message);
    }
  }

  // লগইন স্ক্রিন
  if (!user) {
    return (
      <div className="center">
        <section className="panel">
          <h1>সুষ্মিতা ফেব্রিক্স</h1>
          <p>মোবাইল নম্বর দিয়ে লগইন</p>

          {!confirm ? (
            <form onSubmit={send}>
              <label>মোবাইল নম্বর</label>

              <input
                type="tel"
                value={phone}
                onChange={e => Sphone(e.target.value)}
                placeholder="+8801XXXXXXXXX"
                required
              />

              <div id="captcha"></div>

              <button type="submit">
                OTP পাঠান
              </button>
            </form>
          ) : (
            <form onSubmit={verify}>
              <label>OTP</label>

              <input
                type="text"
                inputMode="numeric"
                value={otp}
                onChange={e => Sotp(e.target.value)}
                placeholder="৬ সংখ্যার OTP দিন"
                required
              />

              <button type="submit">
                লগইন
              </button>

              <button
                type="button"
                className="light"
                onClick={() => {
                  Sc(null);
                  Sotp("");
                  Sm("আবার মোবাইল নম্বর দিন");
                }}
              >
                অন্য নম্বর ব্যবহার করুন
              </button>
            </form>
          )}

          {msg && <p>{msg}</p>}
        </section>
      </div>
    );
  }

  // Profile পাওয়া না গেলে
  if (!profile) {
    return (
      <div className="center">
        <section className="panel">
          <h2>অ্যাকাউন্ট অনুমোদন প্রয়োজন</h2>

          <p>
            Firestore users/{user.uid} ডকুমেন্টে
            role ও active=true সেট করতে হবে।
          </p>

          {msg && <p>{msg}</p>}

          <button onClick={() => signOut(auth)}>
            লগআউট
          </button>
        </section>
      </div>
    );
  }

  // অ্যাকাউন্ট নিষ্ক্রিয় হলে
  if (
    !active ||
    !["owner", "employee"].includes(profile.role)
  ) {
    return (
      <div className="center">
        <section className="panel">
          <h2>অ্যাক্সেস বন্ধ</h2>

          {msg && <p>{msg}</p>}

          <button onClick={() => signOut(auth)}>
            লগআউট
          </button>
        </section>
      </div>
    );
  }

  const nav = [
    ["home", "ড্যাশবোর্ড"],
    ["sale", "বিক্রি"],
    ["purchase", "ক্রয়"],
    ["collect", "বাকি জমা"],
    ["pending", "Pending"],
    ["report", "বিক্রির রিপোর্ট"]
  ];

  return (
    <>
      <header>
        <b>সুষ্মিতা ফেব্রিক্স</b>

        <span>
          {profile.name || user.phoneNumber} ·
          {owner ? "মালিক" : "কর্মচারী"}

          <button
            className="light"
            onClick={() => signOut(auth)}
          >
            লগআউট
          </button>
        </span>
      </header>

      <nav>
        {nav
          .filter(([k]) => owner || k !== "pending")
          .map(([k, n]) => (
            <button
              key={k}
              className={page === k ? "sel" : ""}
              onClick={() => Spage(k)}
            >
              {n}
            </button>
          ))}
      </nav>

      <main>
        {msg && (
          <p className="msg" onClick={() => Sm("")}>
            {msg} ×
          </p>
        )}

        {page === "home" && (
          <>
            <h2>ড্যাশবোর্ড</h2>

            <div className="cards">
              <article>
                মোট বিক্রির এন্ট্রি
                <strong>{sales.length}</strong>
              </article>

              <article>
                মোট বিক্রি
                <strong>
                  {taka(
                    sales.reduce(
                      (a, x) => a + (+x.amount || 0),
                      0
                    )
                  )}
                </strong>
              </article>

              <article>
                Pending অনুরোধ
                <strong>{pending.length}</strong>
              </article>
            </div>
          </>
        )}

        {page === "sale" && (
          <>
            <h2>বিক্রি এন্ট্রি</h2>

            <form onSubmit={sale}>
              <label>তারিখ</label>
              <input
                name="date"
                type="date"
                defaultValue={today()}
                required
              />

              <label>ক্রেতার নাম</label>
              <input name="customer" />

              <label>টাকার পরিমাণ</label>
              <input
                name="amount"
                type="number"
                min="1"
                required
              />

              <label>বাকি হয়েছে?</label>
              <select name="due">
                <option value="no">না</option>
                <option value="yes">হ্যাঁ</option>
              </select>

              <button>বিক্রি সংরক্ষণ</button>
            </form>
          </>
        )}

        {page === "purchase" && (
          <>
            <h2>ক্রয় এন্ট্রি</h2>

            <form onSubmit={purchase}>
              <label>তারিখ</label>
              <input
                name="date"
                type="date"
                defaultValue={today()}
                required
              />

              <label>সরবরাহকারী</label>
              <input name="supplier" />

              <label>পণ্য</label>
              <input name="item" required />

              <label>টাকা</label>
              <input
                name="amount"
                type="number"
                min="1"
                required
              />

              <button>ক্রয় সংরক্ষণ</button>
            </form>
          </>
        )}

        {page === "collect" && (
          <>
            <h2>বাকি টাকা জমার অনুরোধ</h2>

            <form onSubmit={collect}>
              <label>তারিখ</label>
              <input
                name="date"
                type="date"
                defaultValue={today()}
                required
              />

              <label>ক্রেতা</label>
              <input name="customer" required />

              <label>জমার পরিমাণ</label>
              <input
                name="amount"
                type="number"
                min="1"
                required
              />

              <button>
                Pending হিসেবে জমা দিন
              </button>
            </form>

            <p>
              কর্মচারী Pending করতে পারবেন,
              Paid করতে পারবেন না।
            </p>
          </>
        )}

        {page === "pending" && owner && (
          <>
            <h2>Pending অনুমোদন</h2>

            {pending.length === 0 ? (
              "কোনো Pending নেই"
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>ক্রেতা</th>
                    <th>টাকা</th>
                    <th>দিয়েছেন</th>
                    <th>অনুমোদন</th>
                  </tr>
                </thead>

                <tbody>
                  {pending.map(x => (
                    <tr key={x.id}>
                      <td>{x.customer}</td>
                      <td>{taka(x.amount)}</td>
                      <td>{x.employeeName}</td>
                      <td>
                        <button
                          onClick={() =>
                            updateDoc(
                              doc(
                                db,
                                "transactions",
                                x.id
                              ),
                              {
                                status: "paid",
                                approvedBy: user.uid,
                                approvedAt: serverTimestamp()
                              }
                            )
                              .then(() =>
                                Sm("Paid অনুমোদিত")
                              )
                              .catch(error =>
                                Sm(
                                  "অনুমোদন Error: " +
                                  error.message
                                )
                              )
                          }
                        >
                          Paid করুন
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}

        {page === "report" && (
          <>
            <h2>কর্মচারী বিক্রির রিপোর্ট</h2>

            <table>
              <thead>
                <tr>
                  <th>কর্মচারী</th>
                  <th>বিক্রির সংখ্যা</th>
                  <th>মোট টাকা</th>
                </tr>
              </thead>

              <tbody>
                {Object.values(
                  sales.reduce((a, x) => {
                    const k =
                      x.employeeName || "অজানা";

                    a[k] ??= {
                      name: k,
                      count: 0,
                      total: 0
                    };

                    a[k].count++;
                    a[k].total += +x.amount || 0;

                    return a;
                  }, {})
                ).map(x => (
                  <tr key={x.name}>
                    <td>{x.name}</td>
                    <td>{x.count}</td>
                    <td>{taka(x.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </main>
    </>
  );
}

createRoot(
  document.getElementById("root")
).render(<App />);
