// Google Apps Script: deploy as web app executing as the owner.
// Only public catalog data is returned. Keep spreadsheet and Drive private.
function doGet(e) {
  var p = PropertiesService.getScriptProperties();
  var sheet = SpreadsheetApp.openById(p.getProperty('SPREADSHEET_ID')).getSheetByName('Negocios');
  var rows = sheet.getDataRange().getValues().slice(1);
  var shops = rows.filter(function(r){return r[0] && r[10] === true;}).map(function(r){
    return {id:String(r[0]),name:String(r[1]),zone:String(r[2]),lat:Number(r[3]),lon:Number(r[4]),prices:[Number(r[5]),Number(r[6]),Number(r[7])],times:String(r[8]).split(',').map(function(t){return t.trim();}).filter(function(t){return /^([01]\\d|2[0-3]):[0-5]\\d$/.test(t);}),discount:Number(r[9])||0};
  });
  return ContentService.createTextOutput(JSON.stringify({shops:shops,whatsapp:p.getProperty('WHATSAPP')||'',demo:false})).setMimeType(ContentService.MimeType.JSON);
}
// Run manually as owner to create a catalog and private Drive folder.
function setupClyk() {
  var p=PropertiesService.getScriptProperties();
  if(p.getProperty('SPREADSHEET_ID')) throw new Error('Already configured');
  var ss=SpreadsheetApp.create('Clyk - Datos');
  ss.getSheets()[0].setName('Negocios').appendRow(['id','nombre','zona','lat','lon','sedan','suv','pickup','horarios','descuento','activo','drive_file_id']);
  ss.insertSheet('Solicitudes').appendRow(['id','fecha','negocio_id','vehiculo','horario','estado']);
  var folder=DriveApp.createFolder('Clyk - Archivos');
  p.setProperties({SPREADSHEET_ID:ss.getId(),DRIVE_FOLDER_ID:folder.getId()});
  Logger.log(ss.getUrl()); Logger.log(folder.getUrl());
}