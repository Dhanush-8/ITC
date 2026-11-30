using itc.dealer as db from '../db/schema';

service SalesService @(requires: 'authenticated-user') {
    type ImportResult { imported : Integer; failed : Integer; errors : LargeString; }

    @readonly
    entity SalesOrderList  as
        select from db.SalesOrderItems {
           *

        };
        extend entity SalesOrderList with actions {
            action importExcel() returns ImportResult;
            action viewDetails() returns String;
            action downloadDoc() returns String;
        };
    

    @requires: 'JobScheduler'
    action scheduleEmail();


    @readonly
    entity Customers       as projection on db.Customers;

    @readonly
    entity Consignees      as projection on db.Consignees;

    @readonly
    entity Plants          as projection on db.Plants;

    entity SalesOrders     as projection on db.SalesOrders;

    @cds.redirection.target: true
    entity SalesOrderItems as projection on db.SalesOrderItems;

    entity StockLogFiles   as projection on db.StockLogFiles
        actions {
            action importExcel() returns String;
        };

    action exportStocks() returns LargeBinary;


    @readonly
    entity StockList       as
        select from db.StockBatches {
            key ID,
                stockLogRef,
                paperMachine.machineCode as paperMachine,
                material.materialCode    as materialCode,
                material.description     as materialDescription,
                packingType.code         as packingType,
                gsm,
                width,
                length,
                outerDiameter            as rollOD,
                age,
                netWeight
        };

    @readonly
    entity PaperMachines   as projection on db.PaperMachines;

    @readonly
    entity PackingTypes    as projection on db.PackingTypes;

    entity OrderDocuments  as
        projection on db.OrderDocuments {
            *,
            @Core.MediaType         : mimeType
            @Core.ContentDisposition: {
                Filename: fileName,
                Type    : 'inline'
            }
            virtual null as content : LargeBinary
        };

}
