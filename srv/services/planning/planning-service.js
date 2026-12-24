'use strict';

const cds = require('@sap/cds');

const { SELECT, INSERT, UPDATE } = cds.ql;

const { getLogger } = require('../../lib/logging/logger');

const dmsIntegration = require('../../utils/commons/dms-integration');

const {
    SUCCESS,
    ERROR,
    VALIDATION,
    SCOPES,
    LOG
} = require('../../utils/constants/planning-strings');

const logger = getLogger(LOG.CATEGORY);

module.exports = cds.service.impl(async function () {

    const { Planning } = this.entities;

    // =========================================================
    // CONSTANTS
    // =========================================================a

    const PLANNING_FIELDS = [
        'PaperMachine',
        'RunningQuality',
        'RunUpToDate',
        'ChangeoverQuality',
        'RunDateFrom',
        'RunDateTo',
        'FollowedByQuality',
        'Location'
    ];

    // =========================================================
    // COMMON UTILITIES
    // =========================================================

    /**
     * Generate structured logging context.
     */
    const getLogContext = (req, additionalContext = {}) => ({
        correlationId: cds.context?.id || null,
        userId: req.user?.id || null,
        ...additionalContext
    });

    /**
     * Validate authorization scope.
     */
    const validateScope = (req, requiredScope) => {

        if (!req.user || !req.user.is(requiredScope)) {

            logger.warn(
                'Planning authorization failed',
                getLogContext(req, {
                    requiredScope,
                    operation: req.event
                })
            );

            return req.reject(
                403,
                'User is not authorized to perform this operation.'
            );
        }
    };

    /**
     * Normalize date values for comparison.
     */
    const normalizeDate = (value) => {

        if (!value) {
            return null;
        }

        if (value instanceof Date) {
            return value.toISOString().slice(0, 10);
        }

        return String(value).slice(0, 10);
    };

    /**
     * Validate mandatory planning fields.
     */
    const validatePlanningData = (data, req) => {

        const requiredFields = [
            ['PaperMachine', VALIDATION.PAPER_MACHINE_REQUIRED],
            ['RunningQuality', VALIDATION.RUNNING_QUALITY_REQUIRED],
            ['RunUpToDate', VALIDATION.RUN_UP_TO_DATE_REQUIRED],
            ['ChangeoverQuality', VALIDATION.CHANGEOVER_QUALITY_REQUIRED],
            ['RunDateFrom', VALIDATION.RUN_DATE_FROM_REQUIRED],
            ['RunDateTo', VALIDATION.RUN_DATE_TO_REQUIRED],
            ['FollowedByQuality', VALIDATION.FOLLOWED_BY_QUALITY_REQUIRED],
            ['Location', VALIDATION.LOCATION_REQUIRED]
        ];

        for (const [field, message] of requiredFields) {

            if (
                data[field] === undefined ||
                data[field] === null ||
                data[field] === ''
            ) {

                logger.warn(
                    'Planning validation failed',
                    getLogContext(req, {
                        field,
                        reason: message
                    })
                );

                return req.reject(400, message);
            }
        }

        const runDateFrom = normalizeDate(data.RunDateFrom);
        const runDateTo = normalizeDate(data.RunDateTo);

        if (runDateFrom > runDateTo) {

            logger.warn(
                'Planning date range validation failed',
                getLogContext(req, {
                    runDateFrom,
                    runDateTo
                })
            );

            return req.reject(400, ERROR.INVALID_DATE_RANGE);
        }
    };

    /**
     * Extract image information from the action request.
     */
    const getImageData = (data) => {

        if (!data.ImageContent) {
            return null;
        }

        return {
            fileContent: data.ImageContent,
            fileName: data.ImageFileName,
            mimeType: data.ImageMimeType
        };
    };

    /**
     * Upload image using DMS integration utility.
     *
     * Currently generates a dummy document ID.
     * Later this utility will invoke the actual SAP DMS BAPI.
     */
    const processImage = async (imageData, req) => {

        if (!imageData) {
            return null;
        }

        logger.info(
            'Planning image processing initiated',
            getLogContext(req, {
                fileName: imageData.fileName,
                mimeType: imageData.mimeType
            })
        );

        try {

            const dmsResponse =
                await dmsIntegration.uploadDocument(imageData);

            logger.info(
                'Planning image processed successfully',
                getLogContext(req, {
                    documentId: dmsResponse.documentId,
                    fileName: dmsResponse.fileName,
                    fileSize: dmsResponse.fileSize
                })
            );

            return dmsResponse;

        } catch (error) {

            logger.error(
                'Planning image processing failed',
                getLogContext(req, {
                    fileName: imageData.fileName,
                    error: error.message,
                    stack: error.stack
                })
            );

            return req.reject(
                400,
                ERROR.DMS_UPLOAD_FAILED
            );
        }
    };

    /**
     * Build planning data for database persistence.
     * Only approved database fields are copied.
     */
    const buildPlanningData = (data) => {

        const planningData = {};

        for (const field of PLANNING_FIELDS) {

            if (data[field] !== undefined) {
                planningData[field] = data[field];
            }
        }

        return planningData;
    };

    /**
     * Prevent direct entity CREATE and UPDATE operations.
     *
     * All writes must go through the custom actions so that
     * image processing and document ID generation cannot
     * be bypassed.
     */
    this.before('CREATE', Planning, (req) => {

        logger.warn(
            'Direct Planning CREATE is not supported',
            getLogContext(req)
        );

        return req.reject(
            405,
            'Use the createPlanning API to create a planning record.'
        );
    });

    this.before('UPDATE', Planning, (req) => {

        logger.warn(
            'Direct Planning UPDATE is not supported',
            getLogContext(req)
        );

        return req.reject(
            405,
            'Use the updatePlanning API to update a planning record.'
        );
    });

    // =========================================================
    // CREATE PLANNING
    // =========================================================

    /**
     * POST /odata/v4/planning/createPlanning
     *
     * Required scope: Planning.Update
     *
     * Flow:
     * 1. Validate authorization.
     * 2. Validate planning fields.
     * 3. Process image through DMS utility.
     * 4. Generate dummy document ID.
     * 5. Save planning details and document ID in HANA.
     * 6. Return created planning record.
     */
    this.on('createPlanning', async (req) => {

        logger.info(
            'Planning CREATE request initiated',
            getLogContext(req, {
                paperMachine: req.data?.PaperMachine,
                location: req.data?.Location
            })
        );

        try {

            validateScope(req, SCOPES.UPDATE);

            const requestData = req.data;

            // Step 1: Validate planning fields.
            validatePlanningData(requestData, req);

            // Step 2: Extract image details.
            const imageData = getImageData(requestData);

            if (!imageData) {

                logger.warn(
                    'Planning creation rejected: Image missing',
                    getLogContext(req)
                );

                return req.reject(
                    400,
                    ERROR.IMAGE_REQUIRED
                );
            }

            // Step 3: Process image through DMS utility.
            const dmsResponse = await processImage(
                imageData,
                req
            );

            // Step 4: Build database record.
            const planningData = buildPlanningData(requestData);

            planningData.ID = cds.utils.uuid();

            // Store the dummy DMS document reference.
            planningData.DMSDocumentID = dmsResponse.documentId;

            // Step 5: Persist planning record in HANA.
            await INSERT.into(Planning).entries(planningData);

            // Step 6: Retrieve persisted record.
            const createdRecord = await SELECT.one
                .from(Planning)
                .where({ ID: planningData.ID });

            logger.info(
                SUCCESS.PLANNING_CREATED,
                getLogContext(req, {
                    planningId: planningData.ID,
                    documentId: dmsResponse.documentId
                })
            );

            return createdRecord;

        } catch (error) {

            logger.error(
                'Planning CREATE operation failed',
                getLogContext(req, {
                    error: error.message,
                    stack: error.stack
                })
            );

            if (error.statusCode) {
                throw error;
            }

            return req.reject(
                500,
                ERROR.PLANNING_CREATE_FAILED
            );
        }
    });

    // =========================================================
    // UPDATE PLANNING
    // =========================================================

    /**
     * POST /odata/v4/planning/updatePlanning
     *
     * Required scope: Planning.Update
     *
     * ID is mandatory.
     *
     * Image is optional:
     * - If supplied, generate a new DMS document ID.
     * - If not supplied, retain the existing document ID.
     *
     * Only supplied planning fields are updated.
     */
    this.on('updatePlanning', async (req) => {

        const planningId = req.data?.ID;

        logger.info(
            'Planning UPDATE request initiated',
            getLogContext(req, {
                planningId
            })
        );

        try {

            validateScope(req, SCOPES.UPDATE);

            if (!planningId) {

                logger.warn(
                    'Planning update rejected: ID missing',
                    getLogContext(req)
                );

                return req.reject(
                    400,
                    ERROR.PLANNING_ID_REQUIRED
                );
            }

            // Step 1: Retrieve existing planning record.
            const existingRecord = await SELECT.one
                .from(Planning)
                .where({ ID: planningId });

            if (!existingRecord) {

                logger.warn(
                    'Planning record not found for update',
                    getLogContext(req, {
                        planningId
                    })
                );

                return req.reject(
                    404,
                    ERROR.PLANNING_NOT_FOUND
                );
            }

            // Step 2: Build update data.
            const updateData = buildPlanningData(req.data);

            if (!Object.keys(updateData).length &&
                !req.data.ImageContent) {

                return req.reject(
                    400,
                    ERROR.INVALID_REQUEST
                );
            }

            // Step 3: Validate date range using both
            // incoming values and existing database values.
            const runDateFrom = normalizeDate(
                req.data.RunDateFrom !== undefined
                    ? req.data.RunDateFrom
                    : existingRecord.RunDateFrom
            );

            const runDateTo = normalizeDate(
                req.data.RunDateTo !== undefined
                    ? req.data.RunDateTo
                    : existingRecord.RunDateTo
            );

            if (runDateFrom && runDateTo &&
                runDateFrom > runDateTo) {

                logger.warn(
                    'Planning update rejected: Invalid date range',
                    getLogContext(req, {
                        planningId,
                        runDateFrom,
                        runDateTo
                    })
                );

                return req.reject(
                    400,
                    ERROR.INVALID_DATE_RANGE
                );
            }

            // Step 4: Process replacement image if supplied.
            const imageData = getImageData(req.data);

            if (imageData) {

                const dmsResponse = await processImage(
                    imageData,
                    req
                );

                // Replace the old document reference only
                // after successful image processing.
                updateData.DMSDocumentID =
                    dmsResponse.documentId;
            }

            // Step 5: Update HANA record.
            await UPDATE(Planning)
                .set(updateData)
                .where({ ID: planningId });

            // Step 6: Retrieve updated record.
            const updatedRecord = await SELECT.one
                .from(Planning)
                .where({ ID: planningId });

            logger.info(
                SUCCESS.PLANNING_UPDATED,
                getLogContext(req, {
                    planningId,
                    documentId: updatedRecord.DMSDocumentID,
                    imageReplaced: Boolean(imageData)
                })
            );

            return updatedRecord;

        } catch (error) {

            logger.error(
                'Planning UPDATE operation failed',
                getLogContext(req, {
                    planningId,
                    error: error.message,
                    stack: error.stack
                })
            );

            if (error.statusCode) {
                throw error;
            }

            return req.reject(
                500,
                ERROR.PLANNING_UPDATE_FAILED
            );
        }
    });

    // =========================================================
    // GET ALL / GET BY ID
    // =========================================================

    /**
     * GET /odata/v4/planning/Planning
     *
     * GET /odata/v4/planning/Planning(ID)
     *
     * Required scope: Planning.Read
     *
     * Standard CAP READ operation.
     */
    this.before('READ', Planning, (req) => {

        logger.info(
            'Planning READ request initiated',
            getLogContext(req, {
                planningId: req.params?.[0]?.ID || null
            })
        );

        validateScope(req, SCOPES.READ);
    });

    this.after('READ', Planning, (data, req) => {

        const recordCount = Array.isArray(data)
            ? data.length
            : data ? 1 : 0;

        logger.info(
            SUCCESS.PLANNING_FETCHED,
            getLogContext(req, {
                planningId: req.params?.[0]?.ID || null,
                recordCount
            })
        );
    });

    /**
     * Retrieve Planning image from SAP DMS using Planning ID.
     *
     * Flow:
     * 1. Validate Planning.Read scope.
     * 2. Fetch Planning record from HANA using Planning ID.
     * 3. Extract DMSDocumentID.
     * 4. Retrieve image from DMS.
     * 5. Return PlanningID, DMSDocumentID and Image.
     */
    this.on('getPlanningImage', async (req) => {
        const operationId = cds.context?.id;
        const userId = req.user?.id;

        try {
            logger.info('Planning image retrieval initiated', {
                operationId,
                userId,
                planningId: req.data.ID
            });

            // Validate authorization
            if (!req.user.is('Planning.Read')) {
                logger.warn('Unauthorized Planning image retrieval attempt', {
                    operationId,
                    userId
                });

                return req.reject(403, 'You are not authorized to retrieve planning images.');
            }

            // Validate Planning ID
            const planningId = req.data.ID;

            if (!planningId) {
                return req.reject(400, 'Planning ID is required.');
            }

            // Fetch Planning record from HANA
            const planningRecord = await SELECT.one
                .from(Planning)
                .columns('ID', 'DMSDocumentID')
                .where({ ID: planningId });

            if (!planningRecord) {
                logger.warn('Planning record not found for image retrieval', {
                    operationId,
                    userId,
                    planningId
                });

                return req.reject(404, 'Planning record not found.');
            }

            // Validate DMS document reference
            if (!planningRecord.DMSDocumentID) {
                logger.warn('DMS document reference not available', {
                    operationId,
                    planningId
                });

                return req.reject(404, 'No DMS document is associated with this planning record.');
            }

            // Retrieve image from DMS
            const document = await dmsIntegration.getDocument(
                planningRecord.DMSDocumentID
            );

            if (!document || !document.fileContent) {
                logger.error('DMS returned no image content', {
                    operationId,
                    planningId,
                    dmsDocumentId: planningRecord.DMSDocumentID
                });

                return req.reject(502, 'Unable to retrieve the planning image from DMS.');
            }

            logger.info('Planning image retrieved successfully', {
                operationId,
                planningId,
                dmsDocumentId: planningRecord.DMSDocumentID,
                fileName: document.fileName,
                mimeType: document.mimeType
            });

            // Return the structured response defined in CDS
            return {
                PlanningID: planningRecord.ID,
                DMSDocumentID: planningRecord.DMSDocumentID,
                Image: document.fileContent
            };

        } catch (error) {
            logger.error('Planning image retrieval failed', {
                operationId,
                userId,
                planningId: req.data.ID,
                error: error.message,
                stack: error.stack
            });

            if (error.statusCode || error.status) {
                throw error;
            }

            return req.reject(500, 'Failed to retrieve planning image.');
        }
    });

    // =========================================================
    // SERVICE INITIALIZATION
    // =========================================================

    logger.info(
        'Planning service initialized',
        {
            correlationId: cds.context?.id || null
        }
    );

});
