
service DealerTestService {

  function dealerTest() returns {
    userId       : String;
    role         : String;
    allowedErps  : many String;
    selectedErp  : String;
    scopes       : many String;
  };

}
