const cds = require("@sap/cds");

const fetchAll = async () => {
  const erp = await cds.connect.to("ZDEALER_PORTAL_SRV");
  const rows = await erp.run(SELECT.from("ZDEALER_PORTAL_SRV.Business_AreaSet"));
  return rows
    .map((r) => ({ code: r.Busi_Area, description: r.Desc }))
    .sort((a, b) => a.description.localeCompare(b.description));
};

const codeFrom = (where = []) => {
  const i = where.findIndex((t) => t?.ref?.at(-1) === "code");
  return i >= 0 && where[i + 1] === "=" ? where[i + 2]?.val : undefined;
};

const register = (srv, BusinessAreas) => {
  srv.on("READ", BusinessAreas, async (req) => {
    let rows;
    try {
      rows = await fetchAll();
    } catch (e) {
      cds.log("finance").error("Business area fetch from ERP failed", e);
      return req.reject(502, "Unable to fetch business areas from ERP");
    }

    const { SELECT: q } = req.query;
    const code = codeFrom(q.from?.ref?.[0]?.where) ?? codeFrom(q.where);
    if (code !== undefined) rows = rows.filter((r) => r.code === code);

    if (q.one) {
      return rows[0] || req.reject(404, `Business area ${code} not found`);
    }

    const total = rows.length;
    const skip = q.limit?.offset?.val ?? 0;
    const top = q.limit?.rows?.val;
    const page = top === undefined ? rows.slice(skip) : rows.slice(skip, skip + top);
    page.$count = total;
    return page;
  });
};

module.exports = { register, fetchAll };
