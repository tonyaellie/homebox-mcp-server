import { McpAgent } from 'agents/mcp';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type Api from './api';
import createFetchClient, { Middleware } from 'openapi-fetch';
import createClient from 'openapi-react-query';

// Define our MCP agent with tools
export class HomeBoxMCP extends McpAgent {
  server = new McpServer({
    name: 'HomeBox MCP Server',
    version: '0.0.1',
  });
  fetchClient = createFetchClient<Api.paths>({
    baseUrl: 'https://demo.homebox.software/api/',
  });
  accessToken: {
    token: string;
    attachmentToken: string;
  } | null = null;

  async init() {
    const authMiddleware: Middleware = {
      onRequest: async ({ request }) => {
        if (request.url.includes('login')) {
          return;
        }
        if (!this.accessToken) {
          const { data, error } = await this.fetchClient.POST(
            '/v1/users/login',
            {
              body: {
                username: 'demo@example.com',
                password: 'demo',
              },
            }
          );

          if (error || !data || !data.token || !data.attachmentToken) {
            throw new Error('Failed to login!');
          }

          this.accessToken = {
            token: data.token,
            attachmentToken: data.attachmentToken,
          };
        }

        request.headers.set('Authorization', `${this.accessToken.token}`);

        return request;
      },
    };
    this.fetchClient.use(authMiddleware);

    // Simple search tool
    this.server.tool('search', `This allows you to search this instance of HomeBox, the users home asset management. Queries are matched against the name. Make sure to search for singular items, e.g. use set not sets.`, { query: z.string() }, async ({ query }) => {
      const { data, error } = await this.fetchClient.GET('/v1/items', {
				params: {
					query: {
						q: query,
					}
				}
			});
			
			console.log(data, error);

			if (error || !data || !data.items) {
				return { content: [{ type: 'text', text: 'Error fetching data' }] };
			}

			const items = data.items.map((item) => {
				return {
					id: item.id,
					name: item.name,
					description: item.description,
					location: item.location,
				};
			});

      return {
        content: [{ type: 'text', text: JSON.stringify(items, null, 2) }],
      };
    });
  }
}

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);

    if (url.pathname === '/sse' || url.pathname === '/sse/message') {
      return HomeBoxMCP.serveSSE('/sse').fetch(request, env, ctx);
    }

    if (url.pathname === '/mcp') {
      return HomeBoxMCP.serve('/mcp').fetch(request, env, ctx);
    }

    return new Response('Not found', { status: 404 });
  },
};
