export type BusinessPreset = {
  id: string;
  name: string;
  type: string;
  context: string;
};

export const BUSINESS_PRESETS: BusinessPreset[] = [
  {
    id: "dental",
    name: "Brightsmile Dental",
    type: "Dental clinic",
    context:
      "Open Mon-Fri 9:00-18:00, Sat 10:00-14:00.\nCheck-up and cleaning: $90.\nEmergency appointments are kept free every morning.\nCancellations up to 24 hours ahead are free.",
  },
  {
    id: "salon",
    name: "Lavanta Kuaför",
    type: "Hair and beauty salon",
    context:
      "Salı-Pazar 10:00-20:00 açık, pazartesi kapalı.\nKadın saç kesimi 600 TL, fön 300 TL, boya 1.500 TL'den başlar.\nRandevular WhatsApp'tan alınır.",
  },
  {
    id: "consulting",
    name: "Northwind Advisory",
    type: "Small-business accounting consultancy",
    context:
      "Free 20-minute intro call.\nMonthly bookkeeping packages start at $250.\nReplies within one business day.",
  },
];

export type SampleMessage = {
  label: string;
  text: string;
};

export const SAMPLE_MESSAGES: SampleMessage[] = [
  {
    label: "Complaint (EN)",
    text: "I had a filling done last Tuesday and it's been hurting badly since yesterday. I can't sleep and nobody answered the phone this morning. This is really not okay.",
  },
  {
    label: "Appointment (EN)",
    text: "Hi! Do you have anything free next Saturday morning for a check-up? Two of us, ideally back to back.",
  },
  {
    label: "Pricing (EN)",
    text: "How much do you charge for teeth whitening, and do you offer payment in installments?",
  },
  {
    label: "Şikâyet (TR)",
    text: "Dün saçımı boyattım ama istediğim renk olmadı, çok koyu oldu. Bu fiyata bunu beklemiyordum, ne yapacaksınız?",
  },
  {
    label: "Randevu (TR)",
    text: "Merhaba, bu cuma akşamüstü saç kesimi ve fön için yeriniz var mı?",
  },
  {
    label: "Fiyat (TR)",
    text: "Gelin başı ve makyaj paketi ne kadar? Düğünüm haziranda.",
  },
];
