# সুষ্মিতা ফেব্রিক্স — Starter v1

## Firebase সংযোগ
1. `src/firebase.js` খুলুন।
2. Firebase Console → Project settings → Your apps → Web app → SDK setup and configuration থেকে সম্পূর্ণ config বসান।
3. আপনার পাঠানো স্ক্রিনশটে apiKey, authDomain ও storageBucket-এর ডান অংশ কাটা, তাই অসম্পূর্ণ মান বসানো হয়নি।
4. Authentication → Sign-in method-এ Phone Enabled রাখুন। Authorized domains-এ পরে Hosting domain যোগ করুন।
5. Firestore → Rules-এ `firestore.rules` ফাইলের নিয়ম Paste করে Publish করুন।

## ব্যবহারকারী তৈরি
Authentication → Users → Add user-এ Phone provider দিয়ে মালিকসহ পাঁচজনকে তৈরি করুন। তারপর প্রত্যেকের UID কপি করে Firestore `users` collection-এ একই UID-র Document বানান।
মালিকের fields: `name` = `মালিক`, `role` = `owner`, `active` = true
প্রত্যেক কর্মচারীর fields: `name` = কর্মচারীর নাম, `role` = `employee`, `active` = true

## চালানো (কম্পিউটারে)
Node.js 20+ ইনস্টল করে এই ফোল্ডারে:
`npm install`
`npm run dev`
Deploy build: `npm run build`

## বর্তমান MVP-তে
Phone OTP login, role gate, বিক্রি এন্ট্রি, ক্রয় এন্ট্রি, বাকি জমার Pending request, owner-only Pending approval, কর্মচারীভিত্তিক বিক্রির সারাংশ।

## পরবর্তী উন্নয়ন আবশ্যক
এটি পূর্ণাঙ্গ হিসাব সফটওয়্যার নয়। পণ্য স্টক অটো আপডেট, customer-wise বাকি ledger ও আংশিক আদায়, Paid approval-এর transaction-safe reconciliation, audit log, expense/salary, cash/bank accounts, profit-loss, PDF/Excel, backup ও PWA offline mode যোগ করে পরীক্ষা করতে হবে। বাস্তব ব্যবহারের আগে Security Rules-ও পূর্ণাঙ্গভাবে পরীক্ষা করুন।


## এই সংস্করণে Firebase config
`src/firebase.js`-এ আপনার দেওয়া `sushmita-fabrics` Web App Configuration বসানো হয়েছে। এটি ক্লায়েন্ট-সাইড Firebase config; ডেটার নিরাপত্তা Firestore Security Rules এবং Authentication দিয়ে নিয়ন্ত্রণ করতে হবে।

## ফোন OTP লগইনের আগে
1. Firebase Console → Authentication → Sign-in method → Phone চালু রাখুন।
2. Authentication → Settings → Authorized domains-এ আপনার Hosting domain যোগ করুন।
3. পরীক্ষার সময় Firebase Console-এর Phone numbers for testing ব্যবহার করতে পারেন; বাস্তব SMS-এ Spark plan-এর দৈনিক SMS quota সীমিত থাকতে পারে।
4. প্রতিটি মালিক/কর্মচারীকে ফোন OTP দিয়ে প্রথমে লগইন করান। তারপর Authentication-এর UID কপি করে Firestore `users` collection-এ একই UID-র document তৈরি করুন।
5. মালিকের document-এ `role` (string) = `owner`, `active` (boolean) = `true`, `name` (string) দিন। কর্মচারীদের ক্ষেত্রে `role` = `employee`, `active` = `true`, `name` দিন।
6. `firestore.rules` Firebase Console → Firestore Database → Rules-এ প্রকাশ করুন।

**সতর্কতা:** শুধু Firebase config বসালেই অ্যাপ অনলাইনে চালু হয় না। Rules প্রকাশ, UID-ভিত্তিক user profile, Authentication domain এবং Hosting deployment সম্পন্ন করতে হবে।
