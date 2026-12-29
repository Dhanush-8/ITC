"use strict";

const cds = require("@sap/cds");
const dms = require("../../../utils/commons/dms-integration");
const { reject } = require("../common/errors");
const { ENTITIES, CLAIM_DEFAULTS, CLAIM_ERRORS, LOG_CATEGORY } = require("../../../utils/constants/finance-strings");

const { SELECT } = cds.ql;
const log = cds.log(LOG_CATEGORY);

const readContent = async (content, maxBytes) => {
    if (typeof content === "string") content = Buffer.from(content, "base64");
    if (Buffer.isBuffer(content)) return content.length > maxBytes ? null : content;

    const chunks = [];
    let size = 0;
    for await (const chunk of content) {
        size += chunk.length;
        if (size <= maxBytes) chunks.push(chunk);
    }
    return size > maxBytes ? null : Buffer.concat(chunks);
};

const uploadToDms = async (req, next) => {
    if (!req.data.content) return next();

    const maxBytes = CLAIM_DEFAULTS.MAX_DOCUMENT_SIZE;
    const content = await readContent(req.data.content, maxBytes);
    if (!content) return reject(req, CLAIM_ERRORS.DOCUMENT_TOO_LARGE(maxBytes));
    if (!content.length) return reject(req, CLAIM_ERRORS.DOCUMENT_EMPTY);

    const saved = req.event === "UPDATE"
        ? await SELECT.one.from(req.subject).columns("fileName", "mediaType")
        : null;
    if (req.event === "UPDATE" && !saved) return reject(req, CLAIM_ERRORS.DOCUMENT_NOT_FOUND);

    let document;
    try {
        document = await dms.uploadFile({
            content,
            fileName: req.data.fileName ?? saved?.fileName,
            mimeType: req.data.mediaType ?? saved?.mediaType,
        });
    } catch (error) {
        log.error(CLAIM_ERRORS.DMS_UPLOAD_FAILED.message, { error: error?.message, status: error?.reason?.status });
        return reject(req, CLAIM_ERRORS.DMS_UPLOAD_FAILED);
    }

    Object.assign(req.data, {
        content,
        size: document.fileSize,
        dmsDocumentID: document.documentId,
        dmsDocumentType: document.documentType,
        dmsDocumentPart: document.documentPart,
        dmsDocumentVersion: document.documentVersion,
    });
    return next();
};

const register = (srv) => {
    srv.on(["CREATE", "UPDATE"], ENTITIES.CLAIM_DOCUMENTS_PROJECTION, uploadToDms);
};

module.exports = { register };
