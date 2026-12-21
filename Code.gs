// สคริปต์นี้อยู่ใน Google Sheet "master_product" และอ่านสินค้าจากไฟล์นั้นโดยตรง

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle('ระบบสรุปรายการแพ็คของ Shopee')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// ตัดช่องว่างเกิน และไม่สนตัวพิมพ์เล็ก/ใหญ่ เพื่อให้เทียบข้อความได้ตรงกัน
function cleanText(value) {
  return String(value === null || value === undefined ? "" : value)
      .normalize("NFC").replace(/\s+/g, " ").trim();
}
function matchKey(value) { return cleanText(value).toLowerCase(); }
function titleKey(title, option) { return matchKey(title) + "\n" + matchKey(option); }

// อ่านทุกแท็บของ master_product (ข้ามแท็บที่ขึ้นต้นด้วย _ เช่น _stock)
// bySku: ค้นด้วย SKU, byTitle: ค้นด้วย title + option
function loadMaster_() {
  var master = { bySku: {}, byTitle: {}, error: "" };
  try {
    var sheets = SpreadsheetApp.getActiveSpreadsheet().getSheets();
    for (var s = 0; s < sheets.length; s++) {
      if (sheets[s].getName().charAt(0) === "_") continue;
      var data = sheets[s].getDataRange().getDisplayValues();
      var head = data[0].map(matchKey);
      var titleCol = head.indexOf("title");
      var optionCol = head.indexOf("option");
      var skuCol = head.indexOf("sku");
      if (titleCol === -1 || optionCol === -1 || skuCol === -1) continue;
      for (var r = 1; r < data.length; r++) {
        var sku = cleanText(data[r][skuCol]);
        if (sku === "") continue;
        master.bySku[matchKey(sku)] = sku;
        if (cleanText(data[r][titleCol]) !== "") {
          master.byTitle[titleKey(data[r][titleCol], data[r][optionCol])] = sku;
        }
      }
    }
    if (Object.keys(master.bySku).length === 0) master.error = "ไม่พบ SKU ใน master_product";
  } catch (e) {
    master.error = "อ่าน master_product ไม่ได้: " + e.message;
  }
  return master;
}

// อัปเกรด: เพิ่มตัวแปร filterPrinted เพื่อรับค่าเปิด/ปิดการกรองจากหน้าเว็บ
function processUploadedCsv(csvRows, filterPrinted) {
  // 1. ดึงรายการสินค้าจาก master_product
  var master = loadMaster_();
  if (master.error) return { error: master.error };

  // 2. ตรวจสอบหัวคอลัมน์จากไฟล์ที่อัปโหลด
  var headers = csvRows[0];
  var orderIdIdx = headers.indexOf("หมายเลขคำสั่งซื้อ");
  var productIdx = headers.indexOf("ชื่อสินค้า"); 
  var optionIdx = headers.indexOf("ชื่อตัวเลือก"); 
  var qtyIdx = headers.indexOf("จำนวน");
  var shippingMethodIdx = headers.indexOf("วิธีการจัดส่ง");
  var skuIdx = -1, parentSkuIdx = -1;
  for (var h = 0; h < headers.length; h++) {
    var headerName = cleanText(headers[h]);
    if (headerName.indexOf("เลขอ้างอิง Parent SKU") === 0) parentSkuIdx = h;
    else if (headerName.indexOf("เลขอ้างอิง SKU") === 0) skuIdx = h;
  }

  if (orderIdIdx === -1 || productIdx === -1 || qtyIdx === -1 || shippingMethodIdx === -1) {
    return { error: "โครงสร้างไฟล์ไม่ถูกต้อง! กรุณาตรวจสอบว่าเป็นไฟล์ตารางออเดอร์ 'ที่ต้องจัดส่ง' ที่โหลดมาจาก Shopee ใช่หรือไม่" };
  }

  var orders = {};
  var orderSequence = []; 
  var skippedCount = 0;
  var notInMaster = {}; // สินค้าที่หาใน master_product ไม่เจอ
  var skuConflicts = {}; // SKU ใน Shopee ไม่ตรงกับ title + option

  for (var i = 1; i < csvRows.length; i++) {
    var row = csvRows[i];
    if (row.length < headers.length || !row[orderIdIdx]) continue;
    
    var orderId = row[orderIdIdx].toString().trim();
    var productName = row[productIdx] ? row[productIdx].toString().trim() : "";
    var optionName = row[optionIdx] ? row[optionIdx].toString().trim() : ""; 
    var qty = row[qtyIdx];
    var shippingMethod = row[shippingMethodIdx] ? row[shippingMethodIdx].toString().trim() : "";
    
    if(orderId === "") continue;
    
    // 🎯 เงื่อนไขปรับปรุงใหม่: ถ้าเปิดสวิตช์กรอบ (filterPrinted เป็น true) และวิธีการจัดส่งไม่ว่าง ให้ข้าม
    if(filterPrinted && shippingMethod !== "") {
      skippedCount++;
      continue; 
    }
    
    // จับคู่ตามลำดับ: 1) SKU  2) title + option  3) ชื่อเต็มจาก Shopee
    var orderSku = skuIdx !== -1 ? cleanText(row[skuIdx]) : "";
    // Parent SKU ไม่บอกขนาด จึงใช้เฉพาะสินค้าที่ไม่มีตัวเลือก
    if (orderSku === "" && optionName === "" && parentSkuIdx !== -1) {
      orderSku = cleanText(row[parentSkuIdx]);
    }
    var skuFromSku = orderSku !== "" ? master.bySku[matchKey(orderSku)] : undefined;
    var skuFromTitle = master.byTitle[titleKey(productName, optionName)];
    var finalItemName = skuFromSku || skuFromTitle;
    
    if (skuFromSku && skuFromTitle && skuFromSku !== skuFromTitle) {
      skuConflicts["Shopee: " + skuFromSku + " / master: " + skuFromTitle] = true;
    }
    
    if (!finalItemName) {
      finalItemName = productName;
      if (optionName !== "") {
        finalItemName += " -> " + optionName; 
      }
      notInMaster[finalItemName + (orderSku !== "" ? " (SKU: " + orderSku + ")" : "")] = true;
    }
    
    var itemString = finalItemName + "= " + qty;
    
    if(!orders[orderId]) {
      orders[orderId] = [];
      orderSequence.push(orderId);
    }
    orders[orderId].push(itemString);
  }

  // 3. จัดรูปแบบข้อความ
  var plainTextArray = [];
  for (var j = 0; j < orderSequence.length; j++) {
    var combinedItems = orders[orderSequence[j]].join(" / ");
    var rowText = (j + 1) + ". " + combinedItems;
    plainTextArray.push(rowText); 
  }

  return { 
    text: plainTextArray.join('\n'), 
    count: plainTextArray.length,
    skipped: skippedCount,
    isFiltered: filterPrinted,
    notInMaster: Object.keys(notInMaster),
    skuConflicts: Object.keys(skuConflicts)
  };
}
