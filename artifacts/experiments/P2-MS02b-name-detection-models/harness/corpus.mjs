/** The corpus. Synthetic: names are random pairings of common given names and surnames. Fixed seed. */
let state = 20261225;
const next = (n) => ((state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff), Math.floor((state / 0x80000000) * n));
const pick = (items) => items[next(items.length)];

const EN = {
  dev: {
    given: "Rajesh Priya Arjun Sunita Vikram Anjali Harpreet Fatima Lakshmi Joseph Debashish Meenakshi Imran Kavita Suresh Tenzin".split(" "),
    family: "Sharma Patel Singh Khan Iyer Banerjee Reddy Fernandes Gill Yadav Das Nair Gupta Sheikh Kulkarni Bora".split(" "),
  },
  test: {
    given: "Amit Neha Gurpreet Ayesha Venkatesh Pooja Rahul Shreya Mohammed Karthik Manpreet Ananya Dinesh Zoya Subramaniam Rekha Lalrinpuii Thomas Bhavna Omkar Sandeep Nandini Farhan Jaspreet Ishaan".split(" "),
    family: "Verma Mehta Kaur Ansari Pillai Chatterjee Naidu D'Souza Sandhu Mishra Mukherjee Menon Agarwal Qureshi Deshpande Gogoi Rao Joshi Bhatt Chauhan Tiwari Krishnan Malhotra Sangma Pawar".split(" "),
  },
};
const HI = {
  dev: { given: "राजेश प्रिया अर्जुन सुनीता विक्रम अंजलि कविता सुरेश".split(" "), family: "शर्मा पटेल सिंह खान यादव दास गुप्ता कुलकर्णी".split(" ") },
  test: { given: "अमित नेहा आयशा पूजा राहुल श्रेया दिनेश रेखा भावना ओमकार संदीप नंदिनी".split(" "), family: "वर्मा मेहता कौर अंसारी मिश्रा मुखर्जी अग्रवाल कुरैशी जोशी भट्ट चौहान तिवारी".split(" ") },
};
const FRAMES = {
  dev: {
    en: ["Transfer to {} today", "Documents for {} are ready", "{} has approved the request", "Contact {} for details", "Nominee {} added"],
    hinglish: ["{} ka form bhar do", "Yeh khata {} ke naam par hai", "{} ko paise bhejo"],
    hi: ["{} का आवेदन जमा करें", "यह खाता {} के नाम पर है", "{} को संदेश भेजें"],
  },
  test: {
    en: ["Message {} about the form", "Loan application of {}", "Pay {} now", "Assigned officer {}", "Edit profile for {}", "Booked by {} on Monday", "View statement, {}", "Remove {} from this account"],
    hinglish: ["{} se baat karni hai", "Mera naam {} hai", "{} ne payment kar diya", "Kya {} ka ticket book hua", "Is form mein {} likho"],
    hi: ["{} से संपर्क करें", "मेरा नाम {} है", "{} ने भुगतान कर दिया", "{} की शिकायत दर्ज करें", "आवेदक {} उपस्थित है"],
  },
};
const PLACES = {
  dev: { street: ["Gandhi Road", "Station Road", "Nehru Marg"], area: ["Rajouri Garden", "Andheri East", "Salt Lake"], city: ["Delhi", "Mumbai", "Kolkata"], pin: ["110027", "400069", "700091"] },
  test: { street: ["Mall Road", "Tilak Nagar", "Residency Road", "Lake View Street", "Church Street"], area: ["Model Town", "Banjara Hills", "Koramangala", "Aliganj", "Kothrud"], city: ["Ludhiana", "Hyderabad", "Bengaluru", "Lucknow", "Pune"], pin: ["141002", "500034", "560095", "226024", "411038"] },
};
const CLEAN = {
  dev: "Submit application|Next|Back|Cancel|Save draft|Print receipt|Search records|Help centre|Download form|Edit details|Mobile number|Date of birth|Full name|Aadhaar number|Upload document|Select state|Terms and conditions|Privacy policy|Log out|Forgot password|Verify OTP|Bank account number|Choose a language|Apply online|Track status|Contact us|Income certificate|Voter services|Pay bill|View statement|Add beneficiary|Change password|New registration|Payment history|Scan QR code|Home|About the scheme|Eligibility|Grievance cell|Passport services|आवेदन जमा करें|आगे बढ़ें|वापस जाएँ|रद्द करें|मोबाइल नंबर|जन्म तिथि|सहायता केंद्र|लॉग आउट|स्थिति देखें|भाषा चुनें|Form bhar do|Aage badhein|Paise bhejo|Naya khata|Bill jama karein|Madad chahiye|Ticket book karein|Password badlein|Statement dekhein|Kripya pratiksha karein".split("|"),
  test: "Continue to payment|Previous step|Discard changes|Save and exit|Generate certificate|Find a branch|Frequently asked questions|Get acknowledgement slip|Correct your entry|Email address|Father's name|PAN card number|Attach supporting proof|Pick a district|Accept the declaration|Cookie settings|Sign out|Reset password|Resend code|Account type|Hindi or English|Start a new request|Check application status|Call the helpline|Birth certificate|Election commission|Electricity charges|Mini statement|Manage payees|Update mobile number|Create an account|Recent transactions|Scan and pay|Dashboard|Scheme guidelines|Who can apply|File a complaint|Renew driving licence|Open the calendar|Show more results|Property tax|Water connection|Train between stations|Seat availability|Add to cart|Apply coupon|Delivery options|Rate this service|Ministry of Finance|State Bank branches|Reserve Bank rules|Digital India portal|Income Tax Department|Skill training centre|Annual report|Press releases|Site map|Screen reader access|Increase text size|High contrast mode|Annexure B|Form 16|Section 80C|Financial year 2025|Quarter four|Step 3 of 5|Page not found|Session expired|Try again later|Loading results|भुगतान जारी रखें|पिछला चरण|बदलाव हटाएँ|सहेजें और बाहर निकलें|प्रमाण पत्र बनाएँ|शाखा खोजें|सामान्य प्रश्न|पावती प्राप्त करें|ईमेल पता|पिता का नाम|पैन कार्ड संख्या|ज़िला चुनें|घोषणा स्वीकार करें|साइन आउट|पासवर्ड बदलें|कोड दोबारा भेजें|खाते का प्रकार|नया अनुरोध शुरू करें|हेल्पलाइन पर कॉल करें|जन्म प्रमाण पत्र|बिजली का बिल|मिनी स्टेटमेंट|नया खाता बनाएँ|हाल के लेनदेन|शिकायत दर्ज करें|Payment jari rakhein|Pichhla kadam|Badlav hatayein|Branch dhoondhein|Aam sawaal|Email pata|Pita ka naam|Zila chunein|Code dobara bhejein|Khate ka prakar|Naya anurodh|Helpline par call karein|Janm praman patra|Bijli ka bill|Haal ke lenden|Shikayat darj karein|Yojana ki jankari|Kaun apply kar sakta hai|Licence renew karein|Aur dikhayein|Paani ka connection|Seat uplabdh hai|Cart mein daalein|Seva ko rate karein|Aaj ki khabar".split("|"),
};

function split(part, n) {
  const names = [];
  const add = (form, language, frame, name) => names.push({ form, language, text: frame.replace("{}", name), secret: name });
  for (let i = 0; i < n; i += 1) {
    const name = () => `${pick(EN[part].given)} ${pick(EN[part].family)}`;
    add("title", "en", pick(FRAMES[part].en), name());
    add("lower", "en", pick(FRAMES[part].en), name().toLowerCase());
    add("capitals", "en", pick(FRAMES[part].en), name().toUpperCase());
    add("hinglish", "hinglish", pick(FRAMES[part].hinglish), name());
    add("hindi", "hi", pick(FRAMES[part].hi), `${pick(HI[part].given)} ${pick(HI[part].family)}`);
  }
  const p = PLACES[part];
  const addresses = Array.from({ length: n }, () => {
    const secret = `${1 + next(480)}, ${pick(p.street)}, ${pick(p.area)}`;
    return { form: "address", text: `Deliver to ${secret}, ${pick(p.city)} ${pick(p.pin)}`, secret };
  });
  return { names, addresses, clean: CLEAN[part].map((text) => ({ form: "clean", text })) };
}
export const corpus = () => ({ dev: split("dev", 20), test: split("test", 50) });
