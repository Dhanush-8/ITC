using itc.finance as db from '../../../db/finance-schema';
using { ZDEALER_PORTAL_SRV as erp } from '../../external/ZDEALER_PORTAL_SRV';

service FinanceService {

    @readonly
    entity PaymentTypes  as projection on db.PaymentTypes where active = true;

    @readonly
    entity BusinessAreas as projection on erp.Business_AreaSet {
        key Busi_Area as code,
            Desc      as description
    };

}

using from './payments/payments';
using from './invoices/invoices';
using from './claims/claims';
