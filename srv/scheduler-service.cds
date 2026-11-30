
service SchedulerService {

  type ScheduleInput {
    customer        : String;
    orderFromTo     : String;
    plant           : String;
    stocksAsOn      : String;
    reportFormat    : String; // e.g., 'XLSX'
    sendNow         : Boolean;
    recipients      : array of String;
    frequency       : String; // 'DAILY' | 'WEEKLY' | 'LAST_DAY' | 'SELECTED_DATES'
    selectedDays    : array of Integer; // e.g., [1, 15] or [-1] for last day
    deliveryTime    : String; // 'HH:mm' (24-hour format)
  }

  // Triggered from UI "Submit" button
  action scheduleDealerStockReport(input : ScheduleInput) returns String;

  // Triggered by SAP BTP Job Scheduler
  @(requires: 'JobSchedulerTrigger')
  action executeScheduledStockReport(
    customer     : String,
    orderFromTo  : String,
    plant        : String,
    stocksAsOn   : String,
    reportFormat : String,
    recipients   : array of String
  ) returns String;
}