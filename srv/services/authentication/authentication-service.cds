@requires: 'authenticated-user'
service AuthenticationService {

    type ERPValidationResult {
        success      : Boolean;
        erp          : String;
        landingPage  : String;
        message      : String;
    }

    action validateERP(erp: String) returns ERPValidationResult;
}