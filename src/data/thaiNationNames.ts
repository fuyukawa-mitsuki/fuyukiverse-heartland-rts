/**
 * Full 54-Nation Thai Localization for FuyukiVerse 1935: The Promise of Heartland.
 * Covers all 54 canonical playable nations from sheetNations.ts (8 Great, 12 Secondary, 21 Major, 13 Minor).
 */
export interface ThaiNationEntry {
  name: string;
  shortName: string;
  capital: string;
}

export const THAI_NATION_NAMES: Record<string, ThaiNationEntry> = {
  // === GREAT POWERS (8) ===
  GBR: {
    name: 'สหราชอาณาจักรบริเตนใหญ่และไอร์แลนด์',
    shortName: 'บริเตนใหญ่',
    capital: 'ลอนดอน',
  },
  RUS: {
    name: 'สหพันธรัฐรัสเซีย',
    shortName: 'รัสเซีย',
    capital: 'เปโตรกราด',
  },
  FRA: {
    name: 'สาธารณรัฐฝรั่งเศส',
    shortName: 'ฝรั่งเศส',
    capital: 'ปารีส',
  },
  DEU: {
    name: 'ไรช์เยอรมัน',
    shortName: 'เยอรมนี',
    capital: 'เบอร์ลิน',
  },
  USA: {
    name: 'สหรัฐอเมริกา',
    shortName: 'สหรัฐฯ',
    capital: 'วอชิงตัน ดี.ซี.',
  },
  JPN: {
    name: 'จักรวรรดิญี่ปุ่น',
    shortName: 'ญี่ปุ่น',
    capital: 'โตเกียว',
  },
  ITA: {
    name: 'ราชอาณาจักรอิตาลี',
    shortName: 'อิตาลี',
    capital: 'โรม',
  },
  CHI: {
    name: 'จักรวรรดิจีน',
    shortName: 'จีน',
    capital: 'หนานจิง',
  },

  // === SECONDARY POWERS (12) ===
  CAN: {
    name: 'เครือจักรภพแคนาดา',
    shortName: 'แคนาดา',
    capital: 'ออตตาวา',
  },
  IND: {
    name: 'สหพันธ์สาธารณรัฐอินเดีย',
    shortName: 'อินเดีย',
    capital: 'เดลี',
  },
  AUS: {
    name: 'เครือรัฐออสเตรเลีย',
    shortName: 'ออสเตรเลีย',
    capital: 'แคนเบอร์รา',
  },
  POL: {
    name: 'สาธารณรัฐโปแลนด์',
    shortName: 'โปแลนด์',
    capital: 'วอร์ซอ',
  },
  BNL: {
    name: 'สหราชอาณาจักรเบลเยียมและเนเธอร์แลนด์',
    shortName: 'เบเนลักซ์',
    capital: 'แอนต์เวิร์ป',
  },
  MEX: {
    name: 'จักรวรรดิเม็กซิโก',
    shortName: 'เม็กซิโก',
    capital: 'เม็กซิโกซิตี',
  },
  BRZ: {
    name: 'สาธารณรัฐสหรัฐบราซิล',
    shortName: 'บราซิล',
    capital: 'บราซิเลีย',
  },
  BOL: {
    name: 'รัฐโบลิเวีย',
    shortName: 'โบลิเวีย',
    capital: 'ลาปาซ',
  },
  ZAF: {
    name: 'สหภาพแอฟริกาใต้',
    shortName: 'แอฟริกาใต้',
    capital: 'เคปทาวน์',
  },
  TUR: {
    name: 'สาธารณรัฐตุรกี',
    shortName: 'ตุรกี',
    capital: 'คอนสแตนติโนเปิล',
  },
  ESP: {
    name: 'รัฐสเปน',
    shortName: 'สเปน',
    capital: 'มาดริด',
  },
  THA: {
    name: 'ราชอาณาจักรไทย',
    shortName: 'ไทย',
    capital: 'กรุงเทพฯ',
  },

  // === MAJOR POWERS (21) ===
  UCA: {
    name: 'สหรัฐอเมริกากลาง',
    shortName: 'อเมริกากลาง',
    capital: 'เตกูซิกัลปา',
  },
  CAR: {
    name: 'สหพันธ์สาธารณรัฐแคริบเบียน',
    shortName: 'แคริบเบียน',
    capital: 'ซานโตโดมิงโก',
  },
  NOR: {
    name: 'สหพันธ์นอร์ดิก',
    shortName: 'นอร์ดิก',
    capital: 'ออสโล',
  },
  SWE: {
    name: 'ราชอาณาจักรสวีเดน',
    shortName: 'สวีเดน',
    capital: 'สตอกโฮล์ม',
  },
  CHE: {
    name: 'สมาพันธรัฐสวิส',
    shortName: 'สวิตเซอร์แลนด์',
    capital: 'เบิร์น',
  },
  HUN: {
    name: 'สาธารณรัฐฮังการี',
    shortName: 'ฮังการี',
    capital: 'บูดาเปสต์',
  },
  BIH: {
    name: 'สาธารณรัฐบอสเนีย',
    shortName: 'บอสเนีย',
    capital: 'ซาราเยโว',
  },
  SRB: {
    name: 'สาธารณรัฐเซอร์เบีย',
    shortName: 'เซอร์เบีย',
    capital: 'เบลเกรด',
  },
  GRC: {
    name: 'ราชอาณาจักรกรีซ',
    shortName: 'กรีซ',
    capital: 'เอเธนส์',
  },
  BGR: {
    name: 'สาธารณรัฐบัลแกเรีย',
    shortName: 'บัลแกเรีย',
    capital: 'โซเฟีย',
  },
  ROU: {
    name: 'ราชอาณาจักรโรมาเนีย',
    shortName: 'โรมาเนีย',
    capital: 'บูคาเรสต์',
  },
  FIN: {
    name: 'สาธารณรัฐฟินแลนด์',
    shortName: 'ฟินแลนด์',
    capital: 'เฮลซิงกิ',
  },
  PRT: {
    name: 'สาธารณรัฐโปรตุเกส',
    shortName: 'โปรตุเกส',
    capital: 'ลิสบอน',
  },
  MNG: {
    name: 'รัฐมองโกเลีย',
    shortName: 'มองโกเลีย',
    capital: 'อูลานบาตอร์',
  },
  MMR: {
    name: 'สหภาพพม่า',
    shortName: 'พม่า',
    capital: 'ย่างกุ้ง',
  },
  INC: {
    name: 'สหภาพอินโดจีน',
    shortName: 'อินโดจีน',
    capital: 'เว้',
  },
  MYS: {
    name: 'สหพันธรัฐมลายา',
    shortName: 'มลายา',
    capital: 'มะละกา',
  },
  PAL: {
    name: 'สหพันธ์สาธารณรัฐปาเลสไตน์',
    shortName: 'ปาเลสไตน์',
    capital: 'เยรูซาเล็ม',
  },
  HEJ: {
    name: 'สหราชอาณาจักรฮิญาซและนัจญด์',
    shortName: 'ฮิญาซ-นัจญด์',
    capital: 'เจดดาห์',
  },
  IRQ: {
    name: 'สาธารณรัฐเมโสโปเตเมีย',
    shortName: 'เมโสโปเตเมีย',
    capital: 'แบกแดด',
  },
  IRN: {
    name: 'รัฐสุลต่านอิหร่าน',
    shortName: 'อิหร่าน',
    capital: 'เตหะราน',
  },

  // === MINOR POWERS (13) ===
  AFG: {
    name: 'สาธารณรัฐอัฟกานิสถาน',
    shortName: 'อัฟกานิสถาน',
    capital: 'คาบูล',
  },
  NPL: {
    name: 'ราชอาณาจักรเนปาล',
    shortName: 'เนปาล',
    capital: 'กาฐมาณฑุ',
  },
  BTN: {
    name: 'ราชอาณาจักรภูฏาน',
    shortName: 'ภูฏาน',
    capital: 'ทิมพู',
  },
  CRI: {
    name: 'สาธารณรัฐคอสตาริกาที่หนึ่ง',
    shortName: 'คอสตาริกา',
    capital: 'ซานโฮเซ',
  },
  PAN: {
    name: 'สาธารณรัฐปานามา',
    shortName: 'ปานามา',
    capital: 'ปานามาซิตี',
  },
  COL: {
    name: 'สาธารณรัฐโคลอมเบีย',
    shortName: 'โคลอมเบีย',
    capital: 'โบโกตา',
  },
  VEN: {
    name: 'สหรัฐเวเนซุเอลา',
    shortName: 'เวเนซุเอลา',
    capital: 'การากัส',
  },
  ECU: {
    name: 'สาธารณรัฐเอกวาดอร์',
    shortName: 'เอกวาดอร์',
    capital: 'กีโต',
  },
  CHL: {
    name: 'สาธารณรัฐชิลี',
    shortName: 'ชิลี',
    capital: 'ซันติอาโก',
  },
  ARG: {
    name: 'สาธารณรัฐอาร์เจนตินา',
    shortName: 'อาร์เจนตินา',
    capital: 'บัวโนสไอเรส',
  },
  URY: {
    name: 'สาธารณรัฐบูรพาอุรุกวัย',
    shortName: 'อุรุกวัย',
    capital: 'มอนเตวิเดโอ',
  },
  PRY: {
    name: 'ประชาคมปกครองตนเองปารากวัย',
    shortName: 'ปารากวัย',
    capital: 'อะซุนซิออง',
  },
  NZL: {
    name: 'เครือจักรภพนิวซีแลนด์',
    shortName: 'นิวซีแลนด์',
    capital: 'เวลลิงตัน',
  },
};
