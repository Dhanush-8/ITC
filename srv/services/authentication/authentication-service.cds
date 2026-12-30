service PortalService @(path: '/portal') {

    type ErpOption {
        code    : String;
        label   : String;
        enabled : Boolean;
        service : String;
    }

    type UserContext {
        userId         : String;
        roles          : many String;
        scopes         : many String;
        erpOptions     : many ErpOption;
        selectedErp    : String;
        lastErp        : String;
        needsSelection : Boolean;
    }

    function getUserContext() returns UserContext;

    action updateErpPreference(erp : String)
        returns UserContext;
}