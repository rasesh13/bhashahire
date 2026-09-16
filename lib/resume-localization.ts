const exactHindi: Record<string, string> = {
  "12th Pass (MP Board)": "बारहवीं उत्तीर्ण (मध्य प्रदेश बोर्ड)",
  "12th Pass (Commerce)": "बारहवीं उत्तीर्ण (वाणिज्य)",
  "10th Pass": "दसवीं उत्तीर्ण",
  "ITI — Electrician (NCVT)": "आईटीआई — इलेक्ट्रीशियन (एनसीवीटी)",
  "ITI — Fitter (SCVT)": "आईटीआई — फिटर (एससीवीटी)",
  "Basic Computer Applications Certificate": "बेसिक कंप्यूटर एप्लिकेशन प्रमाणपत्र",
  "Residential wiring and basic electrical repair for family and neighbours": "परिवार और पड़ोसियों के लिए घरेलू वायरिंग और बिजली की सामान्य मरम्मत",
  "Maintained fee and attendance records for a neighbourhood tuition centre": "पड़ोस के ट्यूशन केंद्र के शुल्क और उपस्थिति रिकॉर्ड संभाले",
  "Assisted with measuring, filing, drilling and bench-fitting tasks during workshop training": "वर्कशॉप प्रशिक्षण में माप, फाइलिंग, ड्रिलिंग और बेंच-फिटिंग के काम में सहायता की",
  "Full-time · Immediate": "पूर्णकालिक · तुरंत",
  "Full-time · Within 2 weeks": "पूर्णकालिक · दो सप्ताह के भीतर",
  "Apprenticeship · Immediate": "अप्रेंटिसशिप · तुरंत",
  Hindi: "हिंदी",
  English: "अंग्रेज़ी",
  Urdu: "उर्दू",
  "Basic English": "बुनियादी अंग्रेज़ी",
  "Residential wiring": "घरेलू वायरिंग",
  "Electrical troubleshooting": "बिजली की खराबी पहचानना",
  "Hand tools": "हाथ के औज़ार",
  "Basic safety practices": "बुनियादी सुरक्षा अभ्यास",
  "Customer communication": "ग्राहक से संवाद",
  "MS Word": "एमएस वर्ड",
  "MS Excel": "एमएस एक्सेल",
  "Hindi typing": "हिंदी टाइपिंग",
  "Record keeping": "रिकॉर्ड रखना",
  "Bench fitting": "बेंच फिटिंग",
  "Measurement tools": "माप के औज़ार",
  Drilling: "ड्रिलिंग",
  "Workshop safety": "वर्कशॉप सुरक्षा",
  Teamwork: "टीम में काम",
};

export function resumeTextHi(value: string) {
  return exactHindi[value.trim()] || value.trim();
}

export function educationLevelHi(value: string) {
  return ({ "10th": "दसवीं", "12th": "बारहवीं", ITI: "आईटीआई", Diploma: "डिप्लोमा", Graduate: "स्नातक", Other: "अन्य" } as Record<string, string>)[value] || value;
}
