using { ReportsService } from '../reports-service';

type ComplaintStatusRow : {
    customer    : String(40);
    complaintNo : String(10);
};

extend service ReportsService with {

    @requires: 'Complaint.Read'
    function getComplaintStatuses(
        customer    : String(40),
        complaintNo : String(10)
    ) returns array of ComplaintStatusRow;

};
