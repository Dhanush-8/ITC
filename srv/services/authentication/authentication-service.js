const cds = require('@sap/cds');

module.exports = class AuthenticationService
    extends cds.ApplicationService {

    async init() {

        this.on('validateERP', async (req) => {

            // 1. Get authenticated user from CAP security context
            const userId = req.user.id;

            // 2. Get ERP selected by frontend
            const { erp } = req.data;

            // 3. Validate ERP selection
            const supportedERPs = ['ERP1', 'ERP2'];

            if (!supportedERPs.includes(erp)) {
                return req.reject(400, 'Invalid ERP selection');
            }

            // 4. Validate user against selected ERP
            const userExists = await this.validateUserInERP(
                userId,
                erp
            );

            if (!userExists) {
                return req.reject(
                    403,
                    'User is not authorized for the selected ERP'
                );
            }

            // 5. Resolve application role and landing page
            const landingPage = await this.getLandingPage(
                userId,
                erp,
                req.user
            );

            // 6. Return validated context
            return {
                success: true,
                erp,
                landingPage,
                message: 'ERP validation successful'
            };
        });

        return super.init();
    }

    async validateUserInERP(userId, erp) {

        // TODO: Integrate with ERP user validation API
        // Use SAP BTP Destination to connect to the ERP.

        return true;
    }

    async getLandingPage(userId, erp, user) {

        // TODO: Resolve landing page using
        // validated ERP access and XSUAA roles.

        return '/dashboard';
    }
};