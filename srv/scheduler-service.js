const cds = require('@sap/cds');
const xsenv = require('@sap/xsenv');
const axios = require('axios');

module.exports = cds.service.impl(async function () {
  const log = cds.log('email-scheduler');

  // Helper to fetch OAuth2 token for Job Scheduler REST API
  async function getJobSchedulerClient() {
    const { jobscheduler } = xsenv.getServices({
      jobscheduler: { tag: 'jobscheduler' }
    });

    const tokenUrl = `${jobscheduler.uaa.url}/oauth/token`;
    const authHeader = Buffer.from(
      `${jobscheduler.uaa.clientid}:${jobscheduler.uaa.clientsecret}`
    ).toString('base64');

    const tokenRes = await axios.post(
      tokenUrl,
      'grant_type=client_credentials',
      {
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded'
        }
      }
    );

    return axios.create({
      baseURL: jobscheduler.url,
      headers: {
        Authorization: `Bearer ${tokenRes.data.access_token}`,
        'Content-Type': 'application/json'
      }
    });
  }

  // Helper to convert UI inputs into BTP 7-field cron expressions (UTC)
  function buildCronSchedules(input, payloadData) {
    const [hourStr, minStr] = (input.deliveryTime || '09:00').split(':');
    const hour = parseInt(hourStr, 10);
    const minute = parseInt(minStr, 10);

    switch (input.frequency) {
      case 'DAILY':
        return [{
          cron: `* * * * ${hour} ${minute} 0`,
          description: 'Daily Dealer FG Stock Report',
          data: payloadData,
          active: true
        }];

      case 'WEEKLY':
        // Example: Every Monday (mon)
        return [{
          cron: `* * * mon ${hour} ${minute} 0`,
          description: 'Weekly Dealer FG Stock Report',
          data: payloadData,
          active: true
        }];

      case 'LAST_DAY':
        // -1 represents the last day of the month in SAP Job Scheduler
        return [{
          cron: `* * -1 * ${hour} ${minute} 0`,
          description: 'Last Day of Month Dealer FG Stock Report',
          data: payloadData,
          active: true
        }];

      case 'SELECTED_DATES':
        // Create one schedule entry per selected date of the month
        return (input.selectedDays || []).map((day) => ({
          cron: `* * ${day} * ${hour} ${minute} 0`,
          description: `Monthly Day ${day} Dealer FG Stock Report`,
          data: payloadData,
          active: true
        }));

      default:
        throw new Error(`Unsupported frequency: ${input.frequency}`);
    }
  }

  // 1. UI Handler: Send Now OR Create Dynamic Job in BTP
  this.on('scheduleDealerStockReport', async (req) => {
    const { input } = req.data;
    const reportPayload = {
      customer: input.customer,
      orderFromTo: input.orderFromTo,
      plant: input.plant,
      stocksAsOn: input.stocksAsOn,
      reportFormat: input.reportFormat,
      recipients: input.recipients
    };

    // Option A: "Would you like to email the report now?"
    if (input.sendNow) {
      await generateAndEmailReport(reportPayload);
      return 'Report generated and emailed immediately.';
    }

    // Option B: "Would you like to schedule the report?"
    const client = await getJobSchedulerClient();

    // Build your CAP service public HTTPS callback URL
    const appUri = JSON.parse(process.env.VCAP_APPLICATION || '{}').application_uris?.[0];
    const actionUrl = `https://${appUri}/odata/v4/report/executeScheduledStockReport`;

    const schedules = buildCronSchedules(input, reportPayload);

    const jobDefinition = {
      name: `FGStock_${input.customer.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}`,
      description: `Scheduled FG Stock Report for ${input.customer}`,
      action: actionUrl,
      active: true,
      httpMethod: 'POST',
      schedules
    };

    const response = await client.post('/scheduler/jobs', jobDefinition);
    log.info('Created Job Scheduler entry', { location: response.headers.location });

    return `Report scheduled successfully (Job ID: ${response.data._id}).`;
  });

  // 2. Callback Handler: Executed by SAP BTP Job Scheduler
  this.on('executeScheduledStockReport', async (req) => {
    log.info('Executing scheduled FG Stock report', req.data);
    await generateAndEmailReport(req.data);
    return 'Scheduled report processed.';
  });

  async function generateAndEmailReport(params) {
    // Query Dealer FG Stock data, build XLSX buffer, and send via SMTP / BTP Destination
  }
});
