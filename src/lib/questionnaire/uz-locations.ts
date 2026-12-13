/**
 * Uzbekistan's administrative units for the location questions: the Republic
 * of Karakalpakstan, the 12 regions (viloyat) and Tashkent city, each with its
 * districts (tuman) and cities of regional subordination. Names are in Uzbek
 * Latin; the user can always type a place that is not in the list.
 */
import type { L } from "../i18n";

export interface UzRegion {
  value: string;
  label: L;
  districts: string[];
}

export const UZ_REGIONS: UzRegion[] = [
  {
    value: "Toshkent shahri",
    label: { uz: "Toshkent shahri", ru: "г. Ташкент", en: "Tashkent city" },
    districts: ["Bektemir", "Chilonzor", "Mirobod", "Mirzo Ulug‘bek", "Olmazor", "Sergeli", "Shayxontohur", "Uchtepa", "Yakkasaroy", "Yangihayot", "Yashnobod", "Yunusobod"],
  },
  {
    value: "Toshkent viloyati",
    label: { uz: "Toshkent viloyati", ru: "Ташкентская область", en: "Tashkent region" },
    districts: [
      "Nurafshon sh.", "Olmaliq sh.", "Angren sh.", "Bekobod sh.", "Chirchiq sh.", "Ohangaron sh.", "Yangiyo‘l sh.",
      "Bekobod tumani", "Bo‘ka", "Bo‘stonliq", "Chinoz", "Ohangaron tumani", "Oqqo‘rg‘on", "Parkent", "Piskent", "Qibray",
      "Quyichirchiq", "O‘rtachirchiq", "Yuqorichirchiq", "Toshkent tumani", "Yangiyo‘l tumani", "Zangiota",
    ],
  },
  {
    value: "Andijon viloyati",
    label: { uz: "Andijon viloyati", ru: "Андижанская область", en: "Andijan region" },
    districts: [
      "Andijon sh.", "Xonobod sh.", "Andijon tumani", "Asaka", "Baliqchi", "Bo‘ston", "Buloqboshi", "Izboskan", "Jalaquduq",
      "Xo‘jaobod", "Qo‘rg‘ontepa", "Marhamat", "Oltinko‘l", "Paxtaobod", "Shahrixon", "Ulug‘nor",
    ],
  },
  {
    value: "Buxoro viloyati",
    label: { uz: "Buxoro viloyati", ru: "Бухарская область", en: "Bukhara region" },
    districts: ["Buxoro sh.", "Kogon sh.", "Buxoro tumani", "G‘ijduvon", "Jondor", "Kogon tumani", "Olot", "Peshku", "Qorako‘l", "Qorovulbozor", "Romitan", "Shofirkon", "Vobkent"],
  },
  {
    value: "Farg‘ona viloyati",
    label: { uz: "Farg‘ona viloyati", ru: "Ферганская область", en: "Fergana region" },
    districts: [
      "Farg‘ona sh.", "Marg‘ilon sh.", "Qo‘qon sh.", "Quvasoy sh.", "Bag‘dod", "Beshariq", "Buvayda", "Dang‘ara", "Farg‘ona tumani",
      "Furqat", "Oltiariq", "Qo‘shtepa", "Quva", "Rishton", "So‘x", "Toshloq", "Uchko‘prik", "O‘zbekiston tumani", "Yozyovon",
    ],
  },
  {
    value: "Jizzax viloyati",
    label: { uz: "Jizzax viloyati", ru: "Джизакская область", en: "Jizzakh region" },
    districts: ["Jizzax sh.", "Arnasoy", "Baxmal", "Do‘stlik", "Forish", "G‘allaorol", "Mirzacho‘l", "Paxtakor", "Sharof Rashidov", "Yangiobod", "Zafarobod", "Zarbdor", "Zomin"],
  },
  {
    value: "Xorazm viloyati",
    label: { uz: "Xorazm viloyati", ru: "Хорезмская область", en: "Khorezm region" },
    districts: ["Urganch sh.", "Xiva sh.", "Bog‘ot", "Gurlan", "Hazorasp", "Xiva tumani", "Xonqa", "Qo‘shko‘pir", "Shovot", "Tuproqqal’a", "Urganch tumani", "Yangiariq", "Yangibozor"],
  },
  {
    value: "Namangan viloyati",
    label: { uz: "Namangan viloyati", ru: "Наманганская область", en: "Namangan region" },
    districts: ["Namangan sh.", "Chortoq", "Chust", "Davlatobod", "Kosonsoy", "Mingbuloq", "Namangan tumani", "Norin", "Pop", "To‘raqo‘rg‘on", "Uchqo‘rg‘on", "Uychi", "Yangiqo‘rg‘on"],
  },
  {
    value: "Navoiy viloyati",
    label: { uz: "Navoiy viloyati", ru: "Навоийская область", en: "Navoi region" },
    districts: ["Navoiy sh.", "Zarafshon sh.", "G‘ozg‘on sh.", "Karmana", "Konimex", "Navbahor", "Nurota", "Qiziltepa", "Tomdi", "Uchquduq", "Xatirchi"],
  },
  {
    value: "Qashqadaryo viloyati",
    label: { uz: "Qashqadaryo viloyati", ru: "Кашкадарьинская область", en: "Kashkadarya region" },
    districts: [
      "Qarshi sh.", "Shahrisabz sh.", "Chiroqchi", "Dehqonobod", "G‘uzor", "Kasbi", "Kitob", "Koson", "Ko‘kdala", "Mirishkor",
      "Muborak", "Nishon", "Qamashi", "Qarshi tumani", "Shahrisabz tumani", "Yakkabog‘",
    ],
  },
  {
    value: "Samarqand viloyati",
    label: { uz: "Samarqand viloyati", ru: "Самаркандская область", en: "Samarkand region" },
    districts: [
      "Samarqand sh.", "Kattaqo‘rg‘on sh.", "Bulung‘ur", "Ishtixon", "Jomboy", "Kattaqo‘rg‘on tumani", "Narpay", "Nurobod", "Oqdaryo",
      "Pastdarg‘om", "Paxtachi", "Payariq", "Qo‘shrabot", "Samarqand tumani", "Toyloq", "Urgut",
    ],
  },
  {
    value: "Sirdaryo viloyati",
    label: { uz: "Sirdaryo viloyati", ru: "Сырдарьинская область", en: "Syrdarya region" },
    districts: ["Guliston sh.", "Shirin sh.", "Yangiyer sh.", "Boyovut", "Guliston tumani", "Mirzaobod", "Oqoltin", "Sardoba", "Sayxunobod", "Sirdaryo tumani", "Xovos"],
  },
  {
    value: "Surxondaryo viloyati",
    label: { uz: "Surxondaryo viloyati", ru: "Сурхандарьинская область", en: "Surkhandarya region" },
    districts: [
      "Termiz sh.", "Angor", "Bandixon", "Boysun", "Denov", "Jarqo‘rg‘on", "Muzrabot", "Oltinsoy", "Qiziriq", "Qumqo‘rg‘on",
      "Sariosiyo", "Sherobod", "Sho‘rchi", "Termiz tumani", "Uzun",
    ],
  },
  {
    value: "Qoraqalpog‘iston Respublikasi",
    label: { uz: "Qoraqalpog‘iston Respublikasi", ru: "Республика Каракалпакстан", en: "Republic of Karakalpakstan" },
    districts: [
      "Nukus sh.", "Amudaryo", "Beruniy", "Bo‘zatov", "Chimboy", "Ellikqal’a", "Kegeyli", "Mo‘ynoq", "Nukus tumani", "Qanliko‘l",
      "Qo‘ng‘irot", "Qorao‘zak", "Shumanay", "Taxiatosh", "Taxtako‘pir", "To‘rtko‘l", "Xo‘jayli",
    ],
  },
];

/** True when the country answer means Uzbekistan, in any of the three UI languages. */
export const isUzbekistan = (country: unknown) => typeof country === "string" && /uzbek|o[‘'`’]?zbek|узбек|ўзбек/i.test(country);
