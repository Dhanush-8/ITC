using { salesLot, stockLotItem, stockLotDealer, stockTypes }
    from '../../../db/stock-lot';

service StockLotService {

    entity SalesLots as projection on salesLot;

    entity StockLotItems as projection on stockLotItem;

    entity StockLotDealers as projection on stockLotDealer;

    entity StockTypes as projection on stockTypes;

    action downloadExcel();
}