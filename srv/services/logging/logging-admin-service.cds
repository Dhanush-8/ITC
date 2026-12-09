
service LoggingAdminService {

    function getConfiguration() returns LargeString;

    action setGlobalLevel(
        level: String
    ) returns LargeString;

    action setModuleLevel(
        moduleName: String,
        level: String
    ) returns LargeString;

    action resetModuleLevel(
        moduleName: String
    ) returns LargeString;
}
