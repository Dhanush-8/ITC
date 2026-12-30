"use strict";

const cds = require("@sap/cds");
const dms = require("../../../utils/commons/dms-integration");
const { fail, reject } = require("../common/errors");
const { ENTITIES, CLAIM_DEFAULTS, CLAIM_ERRORS, LOG_CATEGORY } = require("../../../utils/constants/finance-strings");

const { SELECT, UPDATE } = cds.ql;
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

const dmsFields = (document) => ({
    size: document.fileSize,
    dmsDocumentID: document.documentId,
    dmsDocumentType: document.documentType,
    dmsDocumentPart: document.documentPart,
    dmsDocumentVersion: document.documentVersion,
});

const logUploadFailure = (error) =>
    log.error(CLAIM_ERRORS.DMS_UPLOAD_FAILED.message, { error: error?.message, status: error?.reason?.status });

const decodeBase64 = (value) => {
    const base64 = String(value ?? "").replace(/^data:[^,]{0,200};base64,/, "").trim();
    return /[^A-Za-z0-9+/=\s]/.test(base64) ? Buffer.alloc(0) : Buffer.from(base64, "base64");
};

const parseDocuments = (req, documents) => {
    const { MAX_DOCUMENTS, MAX_DOCUMENT_SIZE } = CLAIM_DEFAULTS;
    if (documents.length > MAX_DOCUMENTS) {
        fail(req, CLAIM_ERRORS.MAX_DOCUMENTS_EXCEEDED(MAX_DOCUMENTS), "claim/documents");
        return [];
    }
    return documents.map((document, i) => {
        const line = i + 1;
        const target = (field) => `claim/documents/${i}/${field}`;
        const fileName = String(document.fileName ?? "").trim();
        const content = decodeBase64(document.content);
        if (!fileName) fail(req, CLAIM_ERRORS.DOCUMENT_FILE_NAME_REQUIRED(line), target("fileName"));
        if (!content.length) fail(req, CLAIM_ERRORS.DOCUMENT_CONTENT_INVALID(line), target("content"));
        if (content.length > MAX_DOCUMENT_SIZE) {
            fail(req, CLAIM_ERRORS.DOCUMENT_TOO_LARGE(MAX_DOCUMENT_SIZE), target("content"));
        }
        return {
            ID: cds.utils.uuid(),
            fileName,
            mediaType: document.mediaType || "application/octet-stream",
            size: content.length,
            content,
        };
    });
};

const uploadSubmitted = async (db, documents) => {
    const results = [];
    for (const { ID, fileName, mediaType, content } of documents) {
        let document = null;
        try {
            document = await dms.uploadFile({ content, fileName, mimeType: mediaType });
        } catch (error) {
            logUploadFailure(error);
        }
        if (document) {
            await db.run(UPDATE.entity(ENTITIES.CLAIM_DOCUMENTS).set(dmsFields(document)).where({ ID }));
        }
        results.push({ ID, fileName, dmsDocumentID: document?.documentId ?? null, uploaded: !!document });
    }
    return results;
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
        logUploadFailure(error);
        return reject(req, CLAIM_ERRORS.DMS_UPLOAD_FAILED);
    }

    Object.assign(req.data, { content, ...dmsFields(document) });
    return next();
};

const register = (srv) => {
    srv.on(["CREATE", "UPDATE"], ENTITIES.CLAIM_DOCUMENTS_PROJECTION, uploadToDms);
};

module.exports = { register, parseDocuments, uploadSubmitted };
