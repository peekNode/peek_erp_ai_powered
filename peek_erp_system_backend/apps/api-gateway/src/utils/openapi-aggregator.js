const routes = require('../config/routes');
const axios = require('axios');

const SERVICE_DOC_SOURCES = [
  {
    name: 'core-system',
    url: process.env.CORE_SYSTEM_OPENAPI_URL,
  },
  {
    name: 'core-business',
    url: process.env.CORE_BUSINESS_OPENAPI_URL,
  },
  {
    name: 'notification',
    url: process.env.NOTIFICATION_OPENAPI_URL,
  },
];

function buildGatewayPaths() {
  const paths = {};

  routes.forEach((route) => {
    const method = route.method || 'get';

    if (!paths[route.path]) {
      paths[route.path] = {};
    }

    paths[route.path][method] = {
      summary: route.rpc?.pattern || route.event?.name,
      responses: {
        200: {
          description: 'Success',
        },
        502: {
          description: 'Service unavailable',
        },
      },
    };
  });

  return paths;
}

async function fetchServiceOpenAPI(url) {
  if (!url) return null;
  const response = await axios.get(url, { timeout: 3000 });
  return response.data;
}

async function generateOpenAPI() {
  const gatewayPaths = buildGatewayPaths();
  const upstreamDocs = await Promise.all(
    SERVICE_DOC_SOURCES.map(async ({ name, url }) => {
      try {
        const doc = await fetchServiceOpenAPI(url);
        return { name, doc };
      } catch (err) {
        return { name, doc: null };
      }
    }),
  );

  const mergedPaths = { ...gatewayPaths };
  const tags = [{ name: 'api-gateway' }];

  upstreamDocs.forEach(({ name, doc }) => {
    if (!doc?.paths) return;
    Object.assign(mergedPaths, doc.paths);
    tags.push({ name });
  });

  return {
    openapi: '3.0.0',
    info: {
      title: 'API Gateway',
      version: '1.0.0',
    },
    tags,
    paths: mergedPaths,
  };
}

module.exports = { generateOpenAPI };
