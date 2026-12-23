
'use strict';

module.exports = {

    // Service
    SERVICE: {
        NAME: 'PlanningService'
    },

    // Entity
    ENTITY: {
        PLANNING: 'Planning'
    },

    // Success messages
    SUCCESS: {
        PLANNING_CREATED: 'Planning information created successfully.',
        PLANNING_UPDATED: 'Planning information updated successfully.',
        PLANNING_FETCHED: 'Planning information fetched successfully.',
        PLANNING_LIST_FETCHED: 'Planning information retrieved successfully.'
    },

    // Error messages
    ERROR: {
        PLANNING_NOT_FOUND: 'Planning record not found.',
        PLANNING_ID_REQUIRED: 'Planning ID is required.',
        PLANNING_CREATE_FAILED: 'Failed to create planning information.',
        PLANNING_UPDATE_FAILED: 'Failed to update planning information.',
        PLANNING_FETCH_FAILED: 'Failed to fetch planning information.',
        PLANNING_LIST_FETCH_FAILED: 'Failed to retrieve planning information.',

        INVALID_REQUEST: 'Invalid request.',
        INVALID_DATE_RANGE: 'Run Date From cannot be greater than Run Date To.',

        DMS_UPLOAD_FAILED: 'Failed to upload image to DMS.',
        IMAGE_REQUIRED: 'Image is required.'
    },

    // Validation messages
    VALIDATION: {
        PAPER_MACHINE_REQUIRED: 'Paper Machine is required.',
        RUNNING_QUALITY_REQUIRED: 'Running Quality is required.',
        RUN_UP_TO_DATE_REQUIRED: 'Run Up To Date is required.',
        CHANGEOVER_QUALITY_REQUIRED: 'Changeover Quality is required.',
        RUN_DATE_FROM_REQUIRED: 'Run Date From is required.',
        RUN_DATE_TO_REQUIRED: 'Run Date To is required.',
        FOLLOWED_BY_QUALITY_REQUIRED: 'Followed By Quality is required.',
        LOCATION_REQUIRED: 'Location is required.'
    },

    // Authorization scopes
    SCOPES: {
        READ: 'Planning.Read',
        UPDATE: 'Planning.Update'
    },

    // Logging categories
    LOG: {
        CATEGORY: 'planning'
    }
};
