
namespace itc.planning;

using { cuid, managed } from '@sap/cds/common';

entity Planning : cuid, managed {

    PaperMachine       : String(100);
    RunningQuality     : String(100);
    RunUpToDate        : Date;
    ChangeoverQuality  : String(100);

    RunDateFrom        : Date;
    RunDateTo          : Date;

    FollowedByQuality  : String(100);

    Location           : String(100);

    DMSDocumentID      : String(100);
}
