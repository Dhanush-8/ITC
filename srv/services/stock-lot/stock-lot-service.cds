using {itc.stockbidding as db} from '../../../db/stock-lot';


service StockLotService {

    type UploadResult {
        uploadBatchID : UUID;
        status        : String(30);
        totalRows     : Integer;
        acceptedRows  : Integer;
        rejectedRows  : Integer;
        message       : String(500);
        lotNumbers    : array of String;
    }

    action uploadExcel(file: LargeString,
                       fileName: String(255),
                       stockType: String(10),
                       customerName: String(120),
                       plant: String(10),
                       startDateTime: Timestamp,
                       validityEndDateTime: Timestamp) returns UploadResult;

    action uploadStockLot(file: String);
}
