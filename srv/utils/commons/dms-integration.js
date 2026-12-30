
'use strict';

const crypto = require('crypto');
const cds = require('@sap/cds');
const { getLogger } = require('../../lib/logging/logger');

const logger = getLogger('DMSIntegration');

const ERP_SERVICE = 'ZDEALER_PORTAL_SRV';
const UPLOAD_PATH = 'FileUploadSet';

const text = (value) => String(value ?? '').trim();

const toSlug = (fileName) => text(fileName).replace(/[^\x20-\x7e]/g, '_');

const uploadFile = async ({ content, fileName, mimeType }) => {

    const erp = await cds.connect.to(ERP_SERVICE);

    const response = await erp.send({
        method: 'POST',
        path: UPLOAD_PATH,
        data: content,
        headers: {
            accept: 'application/json',
            'content-type': mimeType || 'application/octet-stream',
            slug: toSlug(fileName)
        }
    });

    const document = response?.d ?? response ?? {};
    const documentId = text(document.DocumentNumber);

    if (!documentId) {
        throw new Error('SAP DMS returned no document number.');
    }

    return {
        documentId,
        documentType: text(document.DocumentType),
        documentPart: text(document.DocumentPart),
        documentVersion: text(document.DocumentVersion),
        fileName,
        mimeType,
        fileSize: content.length
    };
};

module.exports = {

    uploadFile,

    /**
     * Upload document to SAP DMS.
     *
     * Current implementation:
     * - Validates incoming image content.
     * - Converts Base64 content to Buffer.
     * - Generates a dummy DMS document ID.
     *
     * Future implementation:
     * - Replace dummy ID generation with SAP DMS BAPI.
     * - Return the actual SAP DMS document reference.
     *
     * @param {Object} document
     * @param {String} document.fileContent - Base64 image content
     * @param {String} document.fileName - Original file name
     * @param {String} document.mimeType - Image MIME type
     *
     * @returns {Promise<Object>}
     */
    uploadDocument: async (document) => {

        const operationId = crypto.randomUUID();

        logger.info(
            'DMS document upload initiated',
            {
                operationId,
                fileName: document?.fileName,
                mimeType: document?.mimeType
            }
        );

        try {

            // Validate request parameters.
            if (!document || !document.fileContent) {
                throw new Error('Image content is required.');
            }

            if (!document.fileName) {
                throw new Error('Image file name is required.');
            }

            if (
                !document.mimeType ||
                !document.mimeType.startsWith('image/')
            ) {
                throw new Error('Invalid image MIME type.');
            }

            // Remove data URI prefix if frontend sends one.
            const base64Content = document.fileContent.replace(
                /^data:image\/[a-zA-Z0-9.+-]+;base64,/,
                ''
            );

            // Validate Base64 format.
            if (
                !base64Content ||
                !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64Content)
            ) {
                throw new Error('Invalid Base64 image content.');
            }

            // Convert Base64 content to binary.
            const fileContent = Buffer.from(
                base64Content,
                'base64'
            );

            if (!fileContent.length) {
                throw new Error('Uploaded image is empty.');
            }

            logger.debug(
                'Image successfully processed',
                {
                    operationId,
                    fileName: document.fileName,
                    fileSize: fileContent.length,
                    mimeType: document.mimeType
                }
            );

            /*
             * =================================================
             * SAP DMS BAPI INTEGRATION POINT
             * =================================================
             *
             * Replace the following dummy ID generation with
             * the actual SAP DMS BAPI invocation.
             *
             * The BAPI will receive:
             * - fileContent
             * - fileName
             * - mimeType
             *
             * Expected response:
             * - Document Type
             * - Document Number
             * - Document Part
             * - Document Version
             *
             * The actual DMS document key should be returned
             * through this utility.
             * =================================================
             */

            const documentId = `DUMMY-${crypto.randomUUID()}`;

            logger.info(
                'DMS document processed successfully',
                {
                    operationId,
                    documentId,
                    fileName: document.fileName,
                    fileSize: fileContent.length
                }
            );

            return {
                documentId,
                fileName: document.fileName,
                mimeType: document.mimeType,
                fileSize: fileContent.length
            };

        } catch (error) {

            logger.error(
                'DMS document processing failed',
                {
                    operationId,
                    fileName: document?.fileName,
                    error: error.message,
                    stack: error.stack
                }
            );

            throw error;
        }
    },

    /**
     * Retrieve document from SAP DMS.
     *
     * Not implemented yet.
     * Will be implemented when SAP DMS connectivity is available.
     *
     * @param {Object} documentKey
     */
    getDocument: async (documentKey) => {

        logger.warn(
            'DMS document retrieval is not implemented',
            {
                documentKey
            }
        );

        throw new Error(
            'DMS document retrieval is not implemented.'
        );
    }

};
