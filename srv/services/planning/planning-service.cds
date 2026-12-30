using { itc.planning as db } from '../../../db/planning-schema';

@path: '/planning'
service PlanningService {

    entity Planning as projection on db.Planning;

    /**
     * Create planning record with image.
     */
    action createPlanning(
        PaperMachine       : String(100),
        RunningQuality     : String(100),
        RunUpToDate        : Date,
        ChangeoverQuality  : String(100),
        RunDateFrom        : Date,
        RunDateTo          : Date,
        FollowedByQuality  : String(100),
        Location           : String(100),
        ImageContent       : LargeString,
        ImageFileName      : String(255),
        ImageMimeType      : String(100)
    ) returns Planning;

    /**
     * Update planning record using ID.
     * All planning fields and image are optional.
     */
    action updatePlanning(
        ID                 : UUID,
        PaperMachine       : String(100),
        RunningQuality     : String(100),
        RunUpToDate        : Date,
        ChangeoverQuality  : String(100),
        RunDateFrom        : Date,
        RunDateTo          : Date,
        FollowedByQuality  : String(100),
        Location           : String(100),
        ImageContent       : LargeString,
        ImageFileName      : String(255),
        ImageMimeType      : String(100)
    ) returns Planning;

    /**
     * Retrieve planning image using Planning ID.
     */
    function getPlanningImage(
        ID : UUID
    ) returns {
        PlanningID    : UUID;
        DMSDocumentID : String(100);
        Image         : LargeString;
    };

}
