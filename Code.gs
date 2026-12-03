function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle('ระบบสรุปรายการแพ็คของ Shopee')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// อัปเกรด: เพิ่มตัวแปร filterPrinted เพื่อรับค่าเปิด/ปิดการกรองจากหน้าเว็บ
function processUploadedCsv(csvRows, filterPrinted) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var mapSheet = ss.getSheetByName("Mapping");
  
  if (!mapSheet) {
    return { error: "ไม่พบหน้า 'Mapping' ใน Google Sheets กรุณาสร้างหน้านี้ก่อนครับ" };
  }
  
  // 1. ดึงข้อมูล Mapping
  var mapData = mapSheet.getDataRange().getValues();
  var mappingList = [];
  for (var i = 1; i < mapData.length; i++) {
    var longName = mapData[i][0].toString().trim();
    var shortName = mapData[i][1].toString().trim();
    if(longName !== "") {
      mappingList.push({ longName: longName, shortName: shortName });
    }
  }
  mappingList.sort(function(a, b) { return b.longName.length - a.longName.length; });

  // 2. ตรวจสอบหัวคอลัมน์จากไฟล์ที่อัปโหลด
  var headers = csvRows[0];
  var orderIdIdx = headers.indexOf("หมายเลขคำสั่งซื้อ");
  var productIdx = headers.indexOf("ชื่อสินค้า"); 
  var optionIdx = headers.indexOf("ชื่อตัวเลือก"); 
  var qtyIdx = headers.indexOf("จำนวน");
  var shippingMethodIdx = headers.indexOf("วิธีการจัดส่ง");

  if (orderIdIdx === -1 || productIdx === -1 || qtyIdx === -1 || shippingMethodIdx === -1) {
    return { error: "โครงสร้างไฟล์ไม่ถูกต้อง! กรุณาตรวจสอบว่าเป็นไฟล์ตารางออเดอร์ 'ที่ต้องจัดส่ง' ที่โหลดมาจาก Shopee ใช่หรือไม่" };
  }

  var orders = {};
  var orderSequence = []; 
  var skippedCount = 0;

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
    
    // ทำการจับคู่ Mapping (Partial Match)
    var mappedName = productName;
    for (var k = 0; k < mappingList.length; k++) {
      if (productName.indexOf(mappingList[k].longName) !== -1) {
        mappedName = mappingList[k].shortName;
        break;
      }
    }
    
    var finalItemName = mappedName;
    if (optionName !== "") {
      finalItemName += " -> " + optionName; 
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
    isFiltered: filterPrinted
  };
}
