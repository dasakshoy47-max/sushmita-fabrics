
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  getAuth
} from "firebase/auth";

import {
  initializeApp,
  getApps
} from "firebase/app";

import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  updateDoc,
  setDoc
} from "firebase/firestore";

import { auth, db, firebaseConfig } from "./firebase";

const phoneToEmail = value => {
  let p = String(value || "").replace(/\D/g, "");

  if (p.startsWith("00880")) p = p.slice(2);
  if (p.startsWith("0")) p = "88" + p;

  if (p === "8801882915334") {
    return "8801@sushmita.local";
  }

  if (p.startsWith("880")) {
    return p + "@sushmita.local";
  }

  return p + "@sushmita.local";
};

const today = () => {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000)
    .toISOString().slice(0, 10);
};

const money = value =>
  "৳ " + Number(value || 0).toLocaleString("en-BD");

function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");

  const [page, setPage] = useState("home");
  const [message, setMessage] = useState("");

  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [pending, setPending] = useState([]);
  const [employees, setEmployees] = useState([]);

  const owner = profile?.role === "owner";
  const active = profile?.active === true;

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async currentUser => {
      setUser(currentUser);
      setProfile(null);

      if (!currentUser) {
        setLoading(false);
        return;
      }

      try {
        const snap = await getDoc(
          doc(db, "users", currentUser.uid)
        );

        if (snap.exists()) {
          setProfile(snap.data());
        } else {
          setMessage("এই অ্যাকাউন্টের অনুমতি পাওয়া যায়নি।");
        }
      } catch (error) {
        setMessage("প্রোফাইল লোড হয়নি: " + error.message);
      }

      setLoading(false);
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user || !profile || !active) return;

    const salesRef = owner
      ? collection(db, "sales")
      : query(
          collection(db, "sales"),
          where("employeeUid", "==", user.uid)
        );

    const transactionRef = owner
      ? collection(db, "transactions")
      : query(
          collection(db, "transactions"),
          where("employeeUid", "==", user.uid)
        );

    const stopSales = onSnapshot(
      salesRef,
      snap => {
        setSales(snap.docs.map(d => ({
          id: d.id,
          ...d.data()
        })));
      },
      error => setMessage("বিক্রির তথ্য: " + error.message)
    );

    const stopTransactions = onSnapshot(
      transactionRef,
      snap => {
        setTransactions(snap.docs.map(d => ({
          id: d.id,
          ...d.data()
        })));
      },
      error => setMessage("বাকির তথ্য: " + error.message)
    );

    let stopPurchases = () => {};
    let stopPending = () => {};
    let stopEmployees = () => {};

    if (owner) {
      stopPurchases = onSnapshot(
        collection(db, "purchases"),
        snap => {
          setPurchases(snap.docs.map(d => ({
            id: d.id,
            ...d.data()
          })));
        },
        error => setMessage("ক্রয়ের তথ্য: " + error.message)
      );

      stopPending = onSnapshot(
        query(
          collection(db, "transactions"),
          where("type", "==", "collection_request"),
          where("status", "==", "pending")
        ),
        snap => {
          setPending(snap.docs.map(d => ({
            id: d.id,
            ...d.data()
          })));
        },
        error => setMessage("অনুমোদনের তথ্য: " + error.message)
      );

      stopEmployees = onSnapshot(
        query(
          collection(db, "users"),
          where("role", "==", "employee")
        ),
        snap => {
          setEmployees(snap.docs.map(d => ({
            id: d.id,
            ...d.data()
          })));
        },
        error => setMessage("কর্মচারীর তথ্য: " + error.message)
      );
    }

    return () => {
      stopSales();
      stopTransactions();
      stopPurchases();
      stopPending();
      stopEmployees();
    };
  }, [user, profile, active, owner]);

  async function login(e) {
    e.preventDefault();

    if (!/^01[3-9]\d{8}$/.test(
      phone.replace(/\D/g, "").replace(/^880/, "0")
    )) {
      setMessage("সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।");
      return;
    }

    if (!/^\d{6}$/.test(pin)) {
      setMessage("৬ সংখ্যার PIN দিন।");
      return;
    }

    try {
      setMessage("লগইন হচ্ছে...");

      await signInWithEmailAndPassword(
        auth,
        phoneToEmail(phone),
        pin
      );

      setPin("");
      setMessage("");
    } catch (error) {
      setMessage("Error: " + error.code + " - " + error.message);      
    }
  }

  async function logout() {
    await signOut(auth);
    setProfile(null);
    setPage("home");
    setPin("");
    setMessage("");
  }

  async function createEmployee(e) {
    e.preventDefault();

    const form = e.currentTarget;
    const data = new FormData(form);

    const name = String(data.get("name") || "").trim();
    const employeePhone = String(data.get("phone") || "").trim();
    const employeePin = String(data.get("pin") || "");

    if (!name) {
      setMessage("কর্মচারীর নাম দিন।");
      return;
    }

    if (!/^01[3-9]\d{8}$/.test(
      employeePhone.replace(/\D/g, "").replace(/^880/, "0")
    )) {
      setMessage("সঠিক মোবাইল নম্বর দিন।");
      return;
    }

    if (!/^\d{6}$/.test(employeePin)) {
      setMessage("PIN অবশ্যই ৬ সংখ্যার হতে হবে।");
      return;
    }

    let secondaryAuth;

    try {
      setMessage("কর্মচারীর অ্যাকাউন্ট তৈরি হচ্ছে...");

      const secondaryName = "employeeCreator";

      const secondaryApp = getApps().find(
        app => app.name === secondaryName
      ) || initializeApp(firebaseConfig, secondaryName);

      secondaryAuth = getAuth(secondaryApp);

      const credential = await createUserWithEmailAndPassword(
        secondaryAuth,
        phoneToEmail(employeePhone),
        employeePin
      );

      await setDoc(
        doc(db, "users", credential.user.uid),
        {
          name,
          phone: employeePhone,
          role: "employee",
          active: true,
          createdAt: serverTimestamp()
        }
      );

      await signOut(secondaryAuth);

      form.reset();
      setMessage("কর্মচারীর অ্যাকাউন্ট তৈরি হয়েছে।");
    } catch (error) {
      if (secondaryAuth) {
        try {
          await signOut(secondaryAuth);
        } catch (_) {}
      }

      setMessage("অ্যাকাউন্ট তৈরি হয়নি: " + error.message);
    }
  }

  async function addSale(e) {
    e.preventDefault();

    const form = e.currentTarget;
    const data = new FormData(form);

    const total = Number(data.get("total"));
    const paid = Number(data.get("paid"));

    if (!Number.isFinite(total) || total <= 0) {
      setMessage("সঠিক বিক্রির পরিমাণ দিন।");
      return;
    }

    if (!Number.isFinite(paid) || paid < 0 || paid > total) {
      setMessage("জমার পরিমাণ বিক্রির পরিমাণের বেশি হতে পারবে না।");
      return;
    }

    const due = total - paid;

    try {
      await addDoc(collection(db, "sales"), {
        date: data.get("date"),
        customer: String(data.get("customer") || "").trim(),
        amount: total,
        paidAmount: paid,
        dueAmount: due,
        employeeUid: user.uid,
        employeeName: profile.name || profile.phone,
        createdAt: serverTimestamp()
      });

      if (due > 0) {
        await addDoc(collection(db, "transactions"), {
          type: "due",
          date: data.get("date"),
          customer: String(data.get("customer") || "").trim(),
          amount: due,
          paidAmount: 0,
          status: "unpaid",
          employeeUid: user.uid,
          employeeName: profile.name || profile.phone,
          createdAt: serverTimestamp()
        });
      }

      form.reset();
      setMessage("বিক্রি সংরক্ষণ হয়েছে।");
    } catch (error) {
      setMessage("বিক্রি সংরক্ষণ হয়নি: " + error.message);
    }
  }

  async function addCollectionRequest(e) {
    e.preventDefault();

    const form = e.currentTarget;
    const data = new FormData(form);
    const amount = Number(data.get("amount"));

    if (!Number.isFinite(amount) || amount <= 0) {
      setMessage("সঠিক টাকার পরিমাণ দিন।");
      return;
    }

    try {
      await addDoc(collection(db, "transactions"), {
        type: "collection_request",
        date: data.get("date"),
        customer: String(data.get("customer") || "").trim(),
        amount,
        status: "pending",
        employeeUid: user.uid,
        employeeName: profile.name || profile.phone,
        createdAt: serverTimestamp()
      });

      form.reset();
      setMessage("টাকা জমার অনুরোধ মালিকের কাছে পাঠানো হয়েছে।");
    } catch (error) {
      setMessage("অনুরোধ পাঠানো যায়নি: " + error.message);
    }
  }

  async function addPurchase(e) {
    e.preventDefault();

    const form = e.currentTarget;
    const data = new FormData(form);
    const amount = Number(data.get("amount"));

    if (!Number.isFinite(amount) || amount <= 0) {
      setMessage("সঠিক ক্রয়মূল্য দিন।");
      return;
    }

    try {
      await addDoc(collection(db, "purchases"), {
        date: data.get("date"),
        supplier: String(data.get("supplier") || "").trim(),
        item: String(data.get("item") || "").trim(),
        amount,
        employeeUid: user.uid,
        employeeName: profile.name || profile.phone,
        createdAt: serverTimestamp()
      });

      form.reset();
      setMessage("ক্রয় সংরক্ষণ হয়েছে।");
    } catch (error) {
      setMessage("ক্রয় সংরক্ষণ হয়নি: " + error.message);
    }
  }

  async function approveCollection(id) {
    try {
      await updateDoc(doc(db, "transactions", id), {
        status: "paid",
        approvedBy: user.uid,
        approvedAt: serverTimestamp()
      });

      setMessage("অনুরোধ Paid করা হয়েছে।");
    } catch (error) {
      setMessage("অনুমোদন হয়নি: " + error.message);
    }
  }

  if (loading) {
    return <div className="screen">লোড হচ্ছে...</div>;
  }

  if (!user) {
    return (
      <div className="screen">
        <div className="login-card">
          <h1>সুষ্মিতা ফেব্রিক্স</h1>
          <p>মোবাইল নম্বর ও PIN দিয়ে লগইন করুন</p>

          <form onSubmit={login}>
            <label>মোবাইল নম্বর</label>
            <input
              type="tel"
              placeholder="01XXXXXXXXX"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              required
            />

            <label>৬ সংখ্যার PIN</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength="6"
              placeholder="••••••"
              value={pin}
              onChange={e => setPin(e.target.value.replace(/\D/g, ""))}
              required
            />

            <button type="submit">লগইন</button>
          </form>

          {message && <p className="message">{message}</p>}
          <small>SMS OTP প্রয়োজন নেই।</small>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="screen">
        <div className="login-card">
          <h2>অ্যাকাউন্ট অনুমোদিত নয়</h2>
          <p>মালিকের সঙ্গে যোগাযোগ করুন।</p>
          <button onClick={logout}>লগআউট</button>
          {message && <p>{message}</p>}
        </div>
      </div>
    );
  }

  if (!active || !["owner", "employee"].includes(profile.role)) {
    return (
      <div className="screen">
        <div className="login-card">
          <h2>আপনার অ্যাকাউন্ট নিষ্ক্রিয়</h2>
          <button onClick={logout}>লগআউট</button>
        </div>
      </div>
    );
  }

  const totalSales = sales.reduce(
    (sum, item) => sum + Number(item.amount || 0), 0
  );

  const totalDue = transactions
    .filter(item => item.type === "due" && item.status === "unpaid")
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const navItems = [
    ["home", "ড্যাশবোর্ড"],
    ["sale", "বিক্রি এন্ট্রি"],
    ["collect", "টাকা জমার অনুরোধ"]
  ];

  if (owner) {
    navItems.push(
      ["purchase", "ক্রয়"],
      ["pending", "অনুমোদন"],
      ["employees", "কর্মচারী"],
      ["report", "রিপোর্ট"]
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h2>সুষ্মিতা ফেব্রিক্স</h2>
          <small>
            {profile.name || profile.phone}
            {" · "}
            {owner ? "মালিক" : "কর্মচারী"}
          </small>
        </div>
        <button className="logout" onClick={logout}>লগআউট</button>
      </header>

      <nav className="navigation">
        {navItems.map(([key, label]) => (
          <button
            key={key}
            className={page === key ? "selected" : ""}
            onClick={() => {
              setPage(key);
              setMessage("");
            }}
          >
            {label}
          </button>
        ))}
      </nav>

      <main className="content">
        {message && (
          <div className="message" onClick={() => setMessage("")}>
            {message}　×
          </div>
        )}

        {page === "home" && (
          <>
            <h2>ড্যাশবোর্ড</h2>

            <div className="cards">
              <div className="stat">
                <span>মোট বিক্রি</span>
                <strong>{money(totalSales)}</strong>
              </div>

              <div className="stat">
                <span>বিক্রির সংখ্যা</span>
                <strong>{sales.length}</strong>
              </div>

              <div className="stat">
                <span>বাকি এন্ট্রি</span>
                <strong>{money(totalDue)}</strong>
              </div>

              {owner && (
                <div className="stat">
                  <span>অনুমোদনের অপেক্ষায়</span>
                  <strong>{pending.length}</strong>
                </div>
              )}
            </div>

            <h3>সাম্প্রতিক বিক্রি</h3>
            {sales.slice(0, 10).map(item => (
              <div className="item" key={item.id}>
                <b>{item.customer || "নাম নেই"}</b>
                <span>{item.date}</span>
                <strong>{money(item.amount)}</strong>
              </div>
            ))}
          </>
        )}

        {page === "sale" && (
          <>
            <h2>বিক্রি এন্ট্রি</h2>

            <form className="form" onSubmit={addSale}>
              <label>তারিখ</label>
              <input
                type="date"
                name="date"
                defaultValue={today()}
                required
              />

              <label>ক্রেতার নাম</label>
              <input name="customer" required />

              <label>মোট বিক্রির টাকা</label>
              <input
                name="total"
                type="number"
                min="1"
                step="0.01"
                required
              />

              <label>এখন জমা দিয়েছে</label>
              <input
                name="paid"
                type="number"
                min="0"
                step="0.01"
                defaultValue="0"
                required
              />

              <button type="submit">বিক্রি সংরক্ষণ</button>
            </form>

            <h3>বিক্রির তালিকা</h3>
            {sales.map(item => (
              <div className="item" key={item.id}>
                <b>{item.customer}</b>
                <span>{item.date}</span>
                <strong>{money(item.amount)}</strong>
                <small>বাকি: {money(item.dueAmount)}</small>
              </div>
            ))}
          </>
        )}

        {page === "collect" && (
          <>
            <h2>টাকা জমার অনুরোধ</h2>

            <form className="form" onSubmit={addCollectionRequest}>
              <label>তারিখ</label>
              <input
                name="date"
                type="date"
                defaultValue={today()}
                required
              />

              <label>ক্রেতার নাম</label>
              <input name="customer" required />

              <label>জমার পরিমাণ</label>
              <input
                name="amount"
                type="number"
                min="1"
                step="0.01"
                required
              />

              <button type="submit">মালিকের কাছে পাঠান</button>
            </form>

            <h3>আমার জমার অনুরোধ</h3>
            {transactions
              .filter(item => item.type === "collection_request")
              .map(item => (
                <div className="item" key={item.id}>
                  <b>{item.customer}</b>
                  <span>{item.date}</span>
                  <strong>{money(item.amount)}</strong>
                  <small>
                    অবস্থা: {item.status === "paid" ? "Paid" : "Pending"}
                  </small>
                </div>
              ))}
          </>
        )}

        {page === "purchase" && owner && (
          <>
            <h2>ক্রয় এন্ট্রি</h2>

            <form className="form" onSubmit={addPurchase}>
              <label>তারিখ</label>
              <input
                name="date"
                type="date"
                defaultValue={today()}
                required
              />

              <label>সরবরাহকারীর নাম</label>
              <input name="supplier" required />

              <label>পণ্যের নাম</label>
              <input name="item" required />

              <label>ক্রয়মূল্য</label>
              <input
                name="amount"
                type="number"
                min="1"
                step="0.01"
                required
              />

              <button type="submit">ক্রয় সংরক্ষণ</button>
            </form>

            <h3>ক্রয়ের তালিকা</h3>
            {purchases.map(item => (
              <div className="item" key={item.id}>
                <b>{item.item}</b>
                <span>{item.supplier}</span>
                <strong>{money(item.amount)}</strong>
                <small>{item.date}</small>
              </div>
            ))}
          </>
        )}

        {page === "pending" && owner && (
          <>
            <h2>টাকা জমার অনুমোদন</h2>

            {pending.length === 0 && (
              <p>কোনো Pending অনুরোধ নেই।</p>
            )}

            {pending.map(item => (
              <div className="item request" key={item.id}>
                <b>ক্রেতা: {item.customer}</b>
                <span>কর্মচারী: {item.employeeName}</span>
                <strong>{money(item.amount)}</strong>
                <span>{item.date}</span>
                <button onClick={() => approveCollection(item.id)}>
                  Paid অনুমোদন করুন
                </button>
              </div>
            ))}
          </>
        )}

        {page === "employees" && owner && (
          <>
            <h2>কর্মচারী অ্যাকাউন্ট তৈরি</h2>

            <form className="form" onSubmit={createEmployee}>
              <label>কর্মচারীর নাম</label>
              <input name="name" required />

              <label>মোবাইল নম্বর</label>
              <input
                name="phone"
                type="tel"
                placeholder="01XXXXXXXXX"
                required
              />

              <label>৬ সংখ্যার PIN</label>
              <input
                name="pin"
                type="password"
                inputMode="numeric"
                maxLength="6"
                required
              />

              <button type="submit">অ্যাকাউন্ট তৈরি করুন</button>
            </form>

            <h3>কর্মচারীর তালিকা</h3>
            {employees.map(item => (
              <div className="item" key={item.id}>
                <b>{item.name}</b>
                <span>{item.phone}</span>
                <strong>
                  {item.active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                </strong>
              </div>
            ))}
          </>
        )}

        {page === "report" && owner && (
          <>
            <h2>কর্মচারী অনুযায়ী বিক্রির রিপোর্ট</h2>

            {Object.values(
              sales.reduce((result, item) => {
                const name = item.employeeName || "অজানা";

                if (!result[name]) {
                  result[name] = {
                    name,
                    count: 0,
                    amount: 0
                  };
                }

                result[name].count += 1;
                result[name].amount += Number(item.amount || 0);

                return result;
              }, {})
            ).map(item => (
              <div className="item" key={item.name}>
                <b>{item.name}</b>
                <span>{item.count}টি বিক্রি</span>
                <strong>{money(item.amount)}</strong>
              </div>
            ))}
          </>
        )}
      </main>

      <footer>
        সুষ্মিতা ফেব্রিক্স · হিসাব ব্যবস্থাপনা
      </footer>
    </div>
  );
}

const style = document.createElement("style");

style.textContent = `
* {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: #f4f5f7;
  color: #222;
  font-family: Arial, sans-serif;
}

button, input {
  font: inherit;
}

button {
  cursor: pointer;
}

.screen {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
}

.login-card {
  background: white;
  width: 100%;
  max-width: 420px;
  padding: 25px;
  border-radius: 14px;
  box-shadow: 0 3px 18px #0001;
}

.login-card h1 {
  color: #183b59;
  text-align: center;
}

.login-card form,
.form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

label {
  font-weight: 600;
  margin-top: 8px;
}

input {
  width: 100%;
  padding: 12px;
  border: 1px solid #ccc;
  border-radius: 8px;
  background: white;
}

button {
  padding: 12px 15px;
  border: 0;
  border-radius: 8px;
  background: #183b59;
  color: white;
  font-weight: 600;
}

.login-card button,
.form button {
  margin-top: 12px;
}

.app {
  min-height: 100vh;
}

.topbar {
  background: #183b59;
  color: white;
  padding: 15px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.topbar h2 {
  margin: 0 0 5px;
}

.logout {
  background: white;
  color: #183b59;
}

.navigation {
  display: flex;
  gap: 7px;
  padding: 10px;
  overflow-x: auto;
  background: white;
  border-bottom: 1px solid #ddd;
}

.navigation button {
  white-space: nowrap;
  background: #e9edf1;
  color: #183b59;
}

.navigation button.selected {
  background: #183b59;
  color: white;
}

.content {
  max-width: 850px;
  padding: 18px;
  margin: auto;
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
  gap: 12px;
}

.stat {
  background: white;
  border-radius: 12px;
  padding: 17px;
  box-shadow: 0 2px 8px #0001;
}

.stat span,
.stat strong {
  display: block;
}

.stat strong {
  margin-top: 12px;
  font-size: 21px;
  color: #183b59;
}

.item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: white;
  padding: 14px;
  border-radius: 10px;
  margin: 10px 0;
  box-shadow: 0 1px 5px #0001;
}

.item strong {
  color: #183b59;
}

.request button {
  margin-top: 8px;
}

.form {
  background: white;
  padding: 17px;
  border-radius: 12px;
  box-shadow: 0 2px 8px #0001;
}

.message {
  padding: 12px;
  background: #fff3cd;
  border-radius: 8px;
  margin: 12px 0;
  overflow-wrap: anywhere;
}

footer {
  text-align: center;
  padding: 25px 10px;
  color: #777;
  font-size: 13px;
}

@media (max-width: 480px) {
  .topbar h2 {
    font-size: 18px;
  }

  .content {
    padding: 12px;
  }
}
`;

document.head.appendChild(style);

const rootElement = document.getElementById("root");

if (rootElement) {
  createRoot(rootElement).render(<App />);
} else {
  document.body.innerHTML = "অ্যাপ চালু হয়নি: index.html-এ root element পাওয়া যায়নি।";
}
