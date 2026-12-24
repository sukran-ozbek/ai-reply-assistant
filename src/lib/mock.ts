import type { Analysis, ReplyRequest } from "./types";

/**
 * Demo mode: a canned answer, so the app can be tried without an API key.
 * It only guesses the category from keywords; the real model does the work
 * when MOCK_AI is not set.
 */
export function mockResponse(req: ReplyRequest): { analysis: Analysis; reply: string } {
  const text = req.message.toLowerCase();
  const turkish = /[çğıöşü]/.test(text) || /\b(merhaba|fiyat|randevu|ne kadar)\b/.test(text);
  const lang: "en" | "tr" = req.replyLanguage === "auto" ? (turkish ? "tr" : "en") : req.replyLanguage;

  const has = (...words: string[]) => words.some((w) => text.includes(w));
  const category: Analysis["category"] = has("hurt", "not okay", "refund", "olmadı", "şikayet", "şikâyet", "beklemiyordum")
    ? "complaint"
    : has("price", "charge", "cost", "how much", "fiyat", "ne kadar", "ücret")
      ? "pricing"
      : has("appointment", "free next", "book", "randevu", "yeriniz var")
        ? "appointment"
        : "question";

  const urgency: Analysis["urgency"] = category === "complaint" ? "high" : category === "appointment" ? "medium" : "low";
  const name = req.businessName;
  const friendly = req.tone === "friendly";

  const en: Record<Analysis["category"], string> = {
    complaint: `${friendly ? "Hi" : "Dear customer"}, thank you for telling us, and we're sorry this happened. We'd like to look into it right away: could you share a time today when we can call you? We'll make sure the issue is put right as soon as possible.\n\nBest regards,\n${name}`,
    appointment: `${friendly ? "Hi there" : "Hello"}, thanks for getting in touch! We'd be happy to see you. We currently have [available time] free; would that work for you? Just reply to confirm and we'll book it.\n\nBest regards,\n${name}`,
    pricing: `${friendly ? "Hi" : "Hello"}, thanks for your question. The price for this service is [price], and our team will confirm the payment options for you. Would you like us to reserve a time for you as well?\n\nBest regards,\n${name}`,
    question: `${friendly ? "Hi" : "Hello"}, thanks for your message. Our team will check the details and get back to you shortly.\n\nBest regards,\n${name}`,
    other: `Hello, thank you for your message. We'll get back to you shortly.\n\nBest regards,\n${name}`,
  };
  const tr: Record<Analysis["category"], string> = {
    complaint: `${friendly ? "Merhaba" : "Değerli müşterimiz"}, bize yazdığınız için teşekkür ederiz, yaşadığınız durum için çok üzgünüz. Konuyu hemen ele almak istiyoruz: bugün size uygun bir saati paylaşırsanız sizi arayalım ve sorunu en kısa sürede çözelim.\n\nSaygılarımızla,\n${name}`,
    appointment: `Merhaba, ilginiz için teşekkür ederiz! Sizi ağırlamaktan memnuniyet duyarız. [uygun saat] için yerimiz var, size uyar mı? Onaylarsanız randevunuzu oluşturalım.\n\nSevgiler,\n${name}`,
    pricing: `Merhaba, sorunuz için teşekkür ederiz. Bu hizmetin ücreti [fiyat]; ödeme seçeneklerini ekibimiz sizinle paylaşacak. Dilerseniz sizin için bir randevu da ayarlayalım.\n\nSaygılarımızla,\n${name}`,
    question: `Merhaba, mesajınız için teşekkür ederiz. Ekibimiz ayrıntıları kontrol edip en kısa sürede size dönecek.\n\nSaygılarımızla,\n${name}`,
    other: `Merhaba, mesajınız için teşekkür ederiz. En kısa sürede size döneceğiz.\n\nSaygılarımızla,\n${name}`,
  };

  const analysis: Analysis = {
    category,
    urgency,
    urgencyReason:
      lang === "tr"
        ? urgency === "high"
          ? "Müşteri memnun değil, hızlı dönüş gerekiyor."
          : "Müşteri birkaç gün içinde yanıt bekliyor."
        : urgency === "high"
          ? "The customer is unhappy and needs a quick response."
          : "The customer expects an answer within a few days.",
    summary: lang === "tr" ? "Demo modu: örnek analiz." : "Demo mode: sample analysis.",
    language: turkish ? "tr" : "en",
    suggestedActions: lang === "tr" ? ["Yanıtı kontrol edip gönder"] : ["Review the draft and send it"],
  };

  return { analysis, reply: (lang === "tr" ? tr : en)[category] };
}
