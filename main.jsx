
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  getAuth
} from "firebase/auth";

import { initializeApp, deleteApp } from "firebase/app";

import {
  collection,
  doc,
  getDocFromServer,
  addDoc,
  setDoc,
  onSnapshot,
  query,
  where,
  updateDoc,
  serverTimestamp
} from "firebase/firestore";

import { auth, db, firebaseConfig } from "./firebase";


function phoneToEmail(value) {
  let n = String(value || "").replace(/\D/g, "");

  if (n.startsWith("00880")) {
    n = n.slice(2);
  }

  if (n.startsWith("880")) {
    // Already has country code
  } else if (n.startsWith("0")) {
    n = "88" + n;
  } else if (n.startsWith("1")) {
    n = "880" + n;
  }

  return n + "@sushmita.local";
}


function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [tab, setTab] = useState("home");

  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [employees, setEmployees] = useState([]);

  const [sale, setSale] = useState({
    product: "",
    qty: "1",
    price: "",
    customer: ""
  });

  const [purchase, setPurchase] = useState({
    product: "",
    qty: "1",
    price: ""
  });

  const [due, setDue] = useState({
    customer: "",
    phone: "",
    amount: "",
    note: ""
  });

  const [collection, setCollection] = useState({
    customer: "",
    amount: "",
    note: ""
  });

  const [newEmployee, setNewEmployee] = useState({
    name: "",
    phone: "",
    pin: ""
  });

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const owner = profile?.role === "owner";
  const active = profile?.active === true;


  // AUTHENTICATION AND PROFILE
  useEffect(() => {
    let cancelled = false;

    const unsubscribe = onAuthStateChanged(
      auth,
      async (u) => {
        if (cancelled) return;

        setUser(u);
        setProfile(null);
        setError("");

        if (!u) {
          setLoading(false);
          return;
        }

        setLoading(true);

        try {
          const userDoc = doc(db, "users", u.uid);
          const snap = await getDocFromServer(userDoc);

          if (cancelled) return;

          if (snap.exists()) {
            setProfile({
              ...snap.data(),
              uid: u.uid
            });
            setError("");
          } else} else {
  setError(
    "ডায়াগনস্টিক রিপোর্ট:\n" +
    "Auth UID: " + u.uid +
    "\nAuth App ID: " + auth.app.options.appId +
    "\nFirestore App ID: " + db.app.options.appId +
    "\nProject: " + db.app.options.projectId +
    "\nDocument: " + snap.ref.path +
    "\nExists: " + snap.exists()
  );
}
        } catch (e) {
          if (!cancelled) {
            setError(
              "প্রোফাইল পড়তে সমস্যা হয়েছে।\n" +
              "Error: " + e.code +
              "\nDetails: " + e.message
            );
          }
        }

        if (!cancelled) {
          setLoading(false);
        }
      },
      (e) => {
        if (!cancelled) {
          setError("Authentication error: " + e.message);
          setLoading(false);
        }
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);


  // LOAD BUSINESS DATA
  useEffect(() => {
    if (!user || !profile || !active) return;

    const uid = user.uid;

    const salesQuery = owner
      ? collection(db, "sales")
      : query(
          collection(db, "sales"),
          where("employeeUid", "==", uid)
        );

    const transQuery = owner
      ? collection(db, "transactions")
      : query(
          collection(db, "transactions"),
          where("employeeUid", "==", uid)
        );

    const stopSales = onSnapshot(
      salesQuery,
      s => {
        setSales(
          s.docs.map(d => ({
            id: d.id,
            ...d.data()
          }))
        );
      },
      e => setError("বিক্রির তথ্য: " + e.message)
    );

    const stopTransactions = onSnapshot(
      transQuery,
      s => {
        setTransactions(
          s.docs.map(d => ({
            id: d.id,
            ...d.data()
          }))
        );
      },
      e => setError("বাকি/কালেকশন: " + e.message)
    );

    let stopPurchases = () => {};
    let stopEmployees = () => {};

    if (owner) {
      stopPurchases = onSnapshot(
        collection(db, "purchases"),
        s => {
          setPurchases(
            s.docs.map(d => ({
              id: d.id,
              ...d.data()
            }))
          );
        },
        e => setError("ক্রয়ের তথ্য: " + e.message)
      );

      stopEmployees = onSnapshot(
        collection(db, "users"),
        s => {
          setEmployees(
            s.docs
              .map(d => ({
                id: d.id,
                ...d.data()
              }))
              .filter(x => x.role === "employee")
          );
        },
        e => setError("কর্মচারীর তথ্য: " + e.message)
      );
    }

    return () => {
      stopSales();
      stopTransactions();
      stopPurchases();
      stopEmployees();
    };

  }, [user, profile, active, owner]);


  // LOGIN
  async function login(e) {
    e.preventDefault();
    setError("");

    if (!/^\d{6}$/.test(pin)) {
      setError("PIN অবশ্যই ৬ সংখ্যার হতে হবে।");
      return;
    }

    setBusy(true);

    try {
      await signInWithEmailAndPassword(
        auth,
        phoneToEmail(phone),
        pin
      );
    } catch (e) {
      setError(
        "লগইন হয়নি: " +
        e.code + " — " + e.message
      );
    }

    setBusy(false);
  }


  // LOGOUT
  async function logout() {
    try {
      await signOut(auth);
      setProfile(null);
      setTab("home");
      setPhone("");
      setPin("");
      setError("");
      setMessage("");
    } catch (e) {
      setError("লগআউট সমস্যা: " + e.message);
    }
  }


  // ADD SALE
  async function addSale(e) {
    e.preventDefault();

    if (
      !sale.product.trim() ||
      Number(sale.qty) <= 0 ||
      Number(sale.price) <= 0
    ) {
      setMessage("পণ্যের নাম, পরিমাণ ও দাম সঠিকভাবে দিন।");
      return;
    }

    setBusy(true);

    try {
      await addDoc(collection(db, "sales"), {
        product: sale.product,
        qty: Number(sale.qty),
        price: Number(sale.price),
        total: Number(sale.qty) * Number(sale.price),
        customer: sale.customer,
        employeeUid: user.uid,
        employeeName: profile.name || "",
        createdAt: serverTimestamp()
      });

      setSale({
        product: "",
        qty: "1",
        price: "",
        customer: ""
      });

      setMessage("বিক্রির হিসাব সংরক্ষণ হয়েছে।");

    } catch (e) {
      setMessage("বিক্রি সংরক্ষণ হয়নি: " + e.message);
    }

    setBusy(false);
  }


  // ADD PURCHASE
  async function addPurchase(e) {
    e.preventDefault();

    if (!owner) return;

    if (
      !purchase.product.trim() ||
      Number(purchase.qty) <= 0 ||
      Number(purchase.price) <= 0
    ) {
      setMessage("ক্রয়ের তথ্য সঠিকভাবে দিন।");
      return;
    }

    setBusy(true);

    try {
      await addDoc(collection(db, "purchases"), {
        product: purchase.product,
        qty: Number(purchase.qty),
        price: Number(purchase.price),
        total: Number(purchase.qty) * Number(purchase.price),
        createdAt: serverTimestamp()
      });

      setPurchase({
        product: "",
        qty: "1",
        price: ""
      });

      setMessage("ক্রয়ের হিসাব সংরক্ষণ হয়েছে.");

    } catch (e) {
      setMessage("ক্রয়ের হিসাব সংরক্ষণ হয়নি: " + e.message);
    }

    setBusy(false);
  }


  // ADD CUSTOMER DUE
  async function addDue(e) {
    e.preventDefault();

    if (!due.customer.trim() || Number(due.amount) <= 0) {
      setMessage("কাস্টমারের নাম ও টাকার পরিমাণ দিন।");
      return;
    }

    setBusy(true);

    try {
      await addDoc(collection(db, "transactions"), {
        type: "due",
        customer: due.customer,
        phone: due.phone,
        amount: Number(due.amount),
        note: due.note,
        status: "unpaid",
        employeeUid: user.uid,
        employeeName: profile.name || "",
        createdAt: serverTimestamp()
      });

      setDue({
        customer: "",
        phone: "",
        amount: "",
        note: ""
      });

      setMessage("কাস্টমারের বাকি সংরক্ষণ হয়েছে।");

    } catch (e) {
      setMessage("বাকি সংরক্ষণ হয়নি: " + e.message);
    }

    setBusy(false);
  }


  // COLLECTION REQUEST
  async function addCollection(e) {
    e.preventDefault();

    if (
      !collection.customer.trim() ||
      Number(collection.amount) <= 0
    ) {
      setMessage("কাস্টমারের নাম ও টাকার পরিমাণ দিন।");
      return;
    }

    setBusy(true);

    try {
      await addDoc(collection(db, "transactions"), {
        type: "collection_request",
        customer: collection.customer,
        amount: Number(collection.amount),
        note: collection.note,
        status: "pending",
        employeeUid: user.uid,
        employeeName: profile.name || "",
        createdAt: serverTimestamp()
      });

      setCollection({
        customer: "",
        amount: "",
        note: ""
      });

      setMessage(
        "টাকা জমার অনুরোধ মালিকের কাছে পাঠানো হয়েছে।"
      );

    } catch (e) {
      setMessage("অনুরোধ পাঠানো যায়নি: " + e.message);
    }

    setBusy(false);
  }


  // OWNER APPROVES COLLECTION
  async function approveCollection(id) {
    if (!owner) return;

    try {
      await updateDoc(
        doc(db, "transactions", id),
        {
          status: "paid",
          approvedBy: user.uid,
          approvedAt: serverTimestamp()
        }
      );

      setMessage("কালেকশন Paid করা হয়েছে।");

    } catch (e) {
      setMessage("অনুমোদন হয়নি: " + e.message);
    }
  }


  // CREATE EMPLOYEE ACCOUNT
  async function createEmployee(e) {
    e.preventDefault();

    if (!owner) return;

    if (!newEmployee.name.trim() || !newEmployee.phone.trim()) {
      setMessage("নাম ও মোবাইল নম্বর দিন।");
      return;
    }

    if (!/^\d{6}$/.test(newEmployee.pin)) {
      setMessage("কর্মচারীর PIN ৬ সংখ্যার হতে হবে।");
      return;
    }

    setBusy(true);

    let secondaryApp = null;

    try {
      secondaryApp = initializeApp(
        firebaseConfig,
        "employee-" + Date.now()
      );

      const secondaryAuth = getAuth(secondaryApp);

      const credential = await createUserWithEmailAndPassword(
        secondaryAuth,
        phoneToEmail(newEmployee.phone),
        newEmployee.pin
      );

      await setDoc(
        doc(db, "users", credential.user.uid),
        {
          name: newEmployee.name,
          phone: newEmployee.phone,
          role: "employee",
          active: true,
          createdAt: serverTimestamp()
        }
      );

      await signOut(secondaryAuth);
      await deleteApp(secondaryApp);
      secondaryApp = null;

      setNewEmployee({
        name: "",
        phone: "",
        pin: ""
      });

      setMessage("কর্মচারীর অ্যাকাউন্ট তৈরি হয়েছে।");

    } catch (e) {
      if (secondaryApp) {
        try {
          await deleteApp(secondaryApp);
        } catch (cleanupError) {
          console.error(cleanupError);
        }
      }

      setMessage(
        "অ্যাকাউন্ট তৈরি হয়নি: " +
        e.code + " — " + e.message
      );
    }

    setBusy(false);
  }


  const totalSales = sales.reduce(
    (n, x) => n + Number(x.total || 0),
    0
  );

  const totalPurchases = purchases.reduce(
    (n, x) => n + Number(x.total || 0),
    0
  );

  const pending = transactions.filter(
    x =>
      x.type === "collection_request" &&
      x.status === "pending"
  );


  if (loading) {
    return (
      <div className="center">
        <h3>লোড হচ্ছে...</h3>
      </div>
    );
  }


  // LOGIN SCREEN
  if (!user) {
    return (
      <div className="login">
        <div className="panel">
          <h1>সুষ্মিতা ফেব্রিক্স</h1>

          <p>
            মোবাইল নম্বর ও ৬ সংখ্যার PIN দিয়ে লগইন করুন
          </p>

          <form onSubmit={login}>
            <label>মোবাইল নম্বর</label>

            <input
              value={phone}
              onChange={e => setPhone(e.target.value)}
              placeholder="01XXXXXXXXX"
              inputMode="numeric"
              required
            />

            <label>৬ সংখ্যার PIN</label>

            <input
              value={pin}
              onChange={e => setPin(e.target.value)}
              placeholder="৬ সংখ্যার PIN"
              type="password"
              inputMode="numeric"
              maxLength="6"
              required
            />

            <button disabled={busy}>
              {busy ? "অপেক্ষা করুন..." : "লগইন"}
            </button>
          </form>

          {error && (
            <p className="error">{error}</p>
          )}
        </div>
      </div>
    );
  }


  // PROFILE NOT FOUND
  if (!profile) {
    return (
      <div className="center">
        <h3>অ্যাকাউন্টের প্রোফাইল পাওয়া যায়নি</h3>

        <p className="error">{error}</p>

        <button onClick={logout}>
          লগআউট
        </button>
      </div>
    );
  }


  // INVALID ACCOUNT
  if (
    !active ||
    !["owner", "employee"].includes(profile.role)
  ) {
    return (
      <div className="center">
        <h3>অ্যাকাউন্ট অনুমোদিত নয়</h3>

        <p>
          মালিকের সঙ্গে যোগাযোগ করুন।
        </p>

        <button onClick={logout}>
          লগআউট
        </button>
      </div>
    );
  }


  return (
    <div className="app">

      <style>{`
        * {
          box-sizing: border-box;
        }

        body {
          margin: 0;
          background: #f4f6fa;
          font-family: Arial, sans-serif;
          color: #172033;
        }

        .app {
          max-width: 850px;
          margin: auto;
          padding: 14px;
        }

        header {
          background: #172b4d;
          color: white;
          padding: 18px;
          border-radius: 14px;
        }

        header h2 {
          margin: 0 0 6px;
        }

        .nav {
          display: flex;
          gap: 7px;
          overflow-x: auto;
          margin: 14px 0;
        }

        button {
          border: 0;
          border-radius: 8px;
          padding: 11px 14px;
          background: #173b70;
          color: white;
          font-weight: bold;
          cursor: pointer;
        }

        button:disabled {
          opacity: .6;
        }

        .nav button {
          white-space: nowrap;
          background: #dce4ef;
          color: #173b70;
        }

        .nav button.selected {
          background: #173b70;
          color: white;
        }

        .panel {
          background: white;
          padding: 17px;
          border-radius: 12px;
          margin: 12px 0;
          box-shadow: 0 2px 9px #0000000c;
        }

        input {
          width: 100%;
          padding: 12px;
          margin: 6px 0 13px;
          border: 1px solid #ccd3df;
          border-radius: 8px;
          font-size: 16px;
        }

        label {
          font-weight: bold;
          font-size: 14px;
        }

        form button {
          width: 100%;
          margin-top: 5px;
        }

        .grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 10px;
        }

        .stat {
          background: #edf3fb;
          padding: 15px;
          border-radius: 10px;
        }

        .stat b {
          display: block;
          font-size: 20px;
          margin-top: 7px;
        }

        .item {
          border-bottom: 1px solid #eee;
          padding: 11px 0;
        }

        .muted {
          color: #687386;
          font-size: 13px;
        }

        .error {
          color: #bd2020;
          overflow-wrap: anywhere;
          white-space: pre-wrap;
        }

        .success {
          color: #167343;
        }

        .center {
          padding: 35px 18px;
          text-align: center;
        }

        .login {
          min-height: 100vh;
          display: grid;
          place-items: center;
          padding: 18px;
        }

        .login .panel {
          width: 100%;
          max-width: 400px;
        }

        h1 {
          text-align: center;
          color: #173b70;
        }

        .right {
          float: right;
        }

        @media(max-width:480px) {
          .grid {
            grid-template-columns: 1fr 1fr;
          }

          .app {
            padding: 9px;
          }
        }
      `}</style>


      <header>
        <h2>সুষ্মিতা ফেব্রিক্স</h2>

        <div>
          {profile.name} · {owner ? "মালিক" : "কর্মচারী"}
        </div>

        <button className="right" onClick={logout}>
          লগআউট
        </button>
      </header>


      <div className="nav">
        {[
          ["home", "হোম"],
          ["sales", "বিক্রি"],
          ["due", "বাকি"],
          ["collection", "টাকা জমা"],

          ...(owner
            ? [
                ["purchases", "ক্রয়"],
                ["approval", "অনুমোদন"],
                ["employees", "কর্মচারী"]
              ]
            : [])
        ].map(([id, title]) => (
          <button
            key={id}
            className={tab === id ? "selected" : ""}
            onClick={() => {
              setTab(id);
              setMessage("");
            }}
          >
            {title}
          </button>
        ))}
      </div>


      {message && (
        <div className="panel success">
          {message}
        </div>
      )}

      {error && (
        <div className="panel error">
          {error}
        </div>
      )}


      {/* HOME */}
      {tab === "home" && (
        <>
          <div className="grid">

            <div className="stat">
              মোট বিক্রি
              <b>
                ৳{totalSales.toLocaleString("en-BD")}
              </b>
            </div>

            {owner && (
              <div className="stat">
                মোট ক্রয়
                <b>
                  ৳{totalPurchases.toLocaleString("en-BD")}
                </b>
              </div>
            )}

            <div className="stat">
              বাকি হিসাব
              <b>
                {transactions.filter(
                  x => x.type === "due"
                ).length}টি
              </b>
            </div>

            {owner && (
              <div className="stat">
                অনুমোদনের অপেক্ষায়
                <b>{pending.length}টি</b>
              </div>
            )}

          </div>

          <div className="panel">
            <h3>সাম্প্রতিক বিক্রি</h3>

            {sales.slice().reverse().slice(0, 8).map(x => (
              <div className="item" key={x.id}>
                {x.product} — ৳
                {Number(x.total || 0).toLocaleString("en-BD")}

                <div className="muted">
                  {x.employeeName || ""}
                </div>
              </div>
            ))}

            {!sales.length && (
              <p className="muted">
                এখনো কোনো বিক্রির হিসাব নেই।
              </p>
            )}
          </div>
        </>
      )}


      {/* SALES */}
      {tab === "sales" && (
        <>
          <div className="panel">
            <h3>নতুন বিক্রি যোগ করুন</h3>

            <form onSubmit={addSale}>
              <label>পণ্যের নাম</label>

              <input
                value={sale.product}
                onChange={e =>
                  setSale({...sale, product: e.target.value})
                }
                required
              />

              <label>পরিমাণ</label>

              <input
                type="number"
                min="1"
                value={sale.qty}
                onChange={e =>
                  setSale({...sale, qty: e.target.value})
                }
                required
              />

              <label>প্রতি পণ্যের বিক্রয় মূল্য</label>

              <input
                type="number"
                min="1"
                value={sale.price}
                onChange={e =>
                  setSale({...sale, price: e.target.value})
                }
                required
              />

              <label>কাস্টমারের নাম (ঐচ্ছিক)</label>

              <input
                value={sale.customer}
                onChange={e =>
                  setSale({...sale, customer: e.target.value})
                }
              />

              <button disabled={busy}>
                বিক্রি সংরক্ষণ
              </button>
            </form>
          </div>

          <div className="panel">
            <h3>বিক্রির তালিকা</h3>

            {sales.slice().reverse().map(x => (
              <div className="item" key={x.id}>
                {x.product} · {x.qty}টি · ৳{x.total}

                <div className="muted">
                  {x.customer}
                  {x.employeeName && " · " + x.employeeName}
                </div>
              </div>
            ))}
          </div>
        </>
      )}


      {/* DUE */}
      {tab === "due" && (
        <>
          <div className="panel">
            <h3>কাস্টমারের বাকি যোগ করুন</h3>

            <form onSubmit={addDue}>
              <label>কাস্টমারের নাম</label>

              <input
                value={due.customer}
                onChange={e =>
                  setDue({...due, customer: e.target.value})
                }
                required
              />

              <label>মোবাইল নম্বর</label>

              <input
                value={due.phone}
                onChange={e =>
                  setDue({...due, phone: e.target.value})
                }
              />

              <label>বাকি টাকার পরিমাণ</label>

              <input
                type="number"
                min="1"
                value={due.amount}
                onChange={e =>
                  setDue({...due, amount: e.target.value})
                }
                required
              />

              <label>বিবরণ</label>

              <input
                value={due.note}
                onChange={e =>
                  setDue({...due, note: e.target.value})
                }
              />

              <button disabled={busy}>
                বাকি সংরক্ষণ
              </button>
            </form>
          </div>

          <div className="panel">
            <h3>বাকির তালিকা</h3>

            {transactions.filter(x => x.type === "due").map(x => (
              <div className="item" key={x.id}>
                {x.customer} — ৳{x.amount}

                <div className="muted">
                  {x.phone} · {x.note || ""}
                </div>
              </div>
            ))}
          </div>
        </>
      )}


      {/* COLLECTION */}
      {tab === "collection" && (
        <>
          <div className="panel">
            <h3>টাকা জমার অনুরোধ</h3>

            <p className="muted">
              আপনার জমা দেওয়া অনুরোধ মালিক অনুমোদন করবেন।
            </p>

            <form onSubmit={addCollection}>
              <label>কাস্টমারের নাম</label>

              <input
                value={collection.customer}
                onChange={e =>
                  setCollection({...collection, customer: e.target.value})
                }
                required
              />

              <label>জমা টাকার পরিমাণ</label>

              <input
                type="number"
                min="1"
                value={collection.amount}
                onChange={e =>
                  setCollection({...collection, amount: e.target.value})
                }
                required
              />

              <label>বিবরণ</label>

              <input
                value={collection.note}
                onChange={e =>
                  setCollection({...collection, note: e.target.value})
                }
              />

              <button disabled={busy}>
                অনুমোদনের জন্য পাঠান
              </button>
            </form>
          </div>

          <div className="panel">
            <h3>জমার অনুরোধের অবস্থা</h3>

            {transactions
              .filter(x => x.type === "collection_request")
              .map(x => (
                <div className="item" key={x.id}>
                  {x.customer} — ৳{x.amount}

                  <div className="muted">
                    অবস্থা:{" "}
                    {x.status === "paid"
                      ? "Paid"
                      : "অনুমোদনের অপেক্ষায়"}
                  </div>
                </div>
              ))}
          </div>
        </>
      )}


      {/* PURCHASES - OWNER ONLY */}
      {tab === "purchases" && owner && (
        <>
          <div className="panel">
            <h3>নতুন ক্রয় যোগ করুন</h3>

            <form onSubmit={addPurchase}>
              <label>পণ্যের নাম</label>

              <input
                value={purchase.product}
                onChange={e =>
                  setPurchase({...purchase, product: e.target.value})
                }
                required
              />

              <label>পরিমাণ</label>

              <input
                type="number"
                min="1"
                value={purchase.qty}
                onChange={e =>
                  setPurchase({...purchase, qty: e.target.value})
                }
                required
              />

              <label>প্রতি পণ্যের ক্রয় মূল্য</label>

              <input
                type="number"
                min="1"
                value={purchase.price}
                onChange={e =>
                  setPurchase({...purchase, price: e.target.value})
                }
                required
              />

              <button disabled={busy}>
                ক্রয় সংরক্ষণ
              </button>
            </form>
          </div>

          <div className="panel">
            <h3>ক্রয়ের তালিকা</h3>

            {purchases.map(x => (
              <div className="item" key={x.id}>
                {x.product} · {x.qty}টি · ৳{x.total}
              </div>
            ))}
          </div>
        </>
      )}


      {/* APPROVAL - OWNER ONLY */}
      {tab === "approval" && owner && (
        <div className="panel">
          <h3>টাকা জমার অনুমোদন</h3>

          {pending.map(x => (
            <div className="item" key={x.id}>
              <b>
                {x.customer} — ৳{x.amount}
              </b>

              <div className="muted">
                জমা দিয়েছেন: {x.employeeName}
              </div>

              <button
                onClick={() => approveCollection(x.id)}
              >
                Paid অনুমোদন করুন
              </button>
            </div>
          ))}

          {!pending.length && (
            <p className="muted">
              কোনো অপেক্ষমাণ অনুরোধ নেই।
            </p>
          )}
        </div>
      )}


      {/* EMPLOYEES - OWNER ONLY */}
      {tab === "employees" && owner && (
        <>
          <div className="panel">
            <h3>নতুন কর্মচারীর অ্যাকাউন্ট তৈরি</h3>

            <form onSubmit={createEmployee}>
              <label>কর্মচারীর নাম</label>

              <input
                value={newEmployee.name}
                onChange={e =>
                  setNewEmployee({...newEmployee, name: e.target.value})
                }
                required
              />

              <label>মোবাইল নম্বর</label>

              <input
                value={newEmployee.phone}
                onChange={e =>
                  setNewEmployee({...newEmployee, phone: e.target.value})
                }
                required
              />

              <label>৬ সংখ্যার PIN</label>

              <input
                type="password"
                inputMode="numeric"
                maxLength="6"
                value={newEmployee.pin}
                onChange={e =>
                  setNewEmployee({...newEmployee, pin: e.target.value})
                }
                required
              />

              <button disabled={busy}>
                অ্যাকাউন্ট তৈরি করুন
              </button>
            </form>
          </div>

          <div className="panel">
            <h3>কর্মচারীর তালিকা</h3>

            {employees.map(x => (
              <div className="item" key={x.id}>
                {x.name} — {x.phone}
              </div>
            ))}
          </div>
        </>
      )}

    </div>
  );
}


createRoot(
  document.getElementById("root")
).render(<App />);
