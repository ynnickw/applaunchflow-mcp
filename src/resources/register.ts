import { Buffer } from "node:buffer";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/server";
import type { AppLaunchFlowClient } from "../client/api.js";
import { upstreamSignal } from "../request-context.js";
import {
  buildTemplatePreviewUrl,
  decorateTemplatePayload,
  isSafeTemplateId,
  isTemplatePreviewDeviceType,
} from "../template-previews.js";
import {
  PROJECT_CREATION_RESOURCE,
  SUPPORTED_DEVICES,
  TRANSFORM_SCHEMA_RESOURCE,
  WORKFLOW_GUIDE_RESOURCE,
} from "./data.js";
import { EDITOR_FEATURES, getFullEditorReference } from "./editor-reference.js";

const serializedStaticResources = new Map<string, string>();

function asJsonResource(uri: string, payload: unknown) {
  return {
    contents: [
      {
        uri,
        mimeType: "application/json",
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function asCachedStaticJsonResource(
  uri: string,
  cacheKey: string,
  payloadFactory: () => unknown,
) {
  let text = serializedStaticResources.get(cacheKey);
  if (text === undefined) {
    text = JSON.stringify(payloadFactory(), null, 2);
    serializedStaticResources.set(cacheKey, text);
  }
  return {
    contents: [
      {
        uri,
        mimeType: "application/json",
        text,
      },
    ],
  };
}

function asBinaryResource(uri: string, mimeType: string, blob: string) {
  return {
    contents: [
      {
        uri,
        mimeType,
        blob,
      },
    ],
  };
}

export function registerResources(
  server: McpServer,
  client: AppLaunchFlowClient,
): void {
  for (const feature of EDITOR_FEATURES) {
    server.registerResource(`editing-${feature}`, `applaunchflow://editing/${feature}`, {
      title: `${feature} complete editing reference`,
      description: "Complete current editor contracts, validators, catalogs, coordinate units and safe editing workflow. For smaller targeted responses use get_editing_reference.",
      mimeType: "application/json",
    }, async uri => asCachedStaticJsonResource(uri.href, `editing:${feature}`, () => getFullEditorReference(feature)));
  }
  server.registerResource(
    "layout-schema",
    "applaunchflow://schema/layout",
    {
      title: "Layout Schema",
      description:
        "Full field-level reference for the layout JSON used by BOTH screenshots and social graphics: every node type, its properties and valid value ranges. Read before hand-writing or editing layout JSON.",
      mimeType: "application/json",
    },
    async (uri) => asCachedStaticJsonResource(uri.href, "editing:screenshots", () => getFullEditorReference("screenshots")),
  );

  server.registerResource(
    "video-config-schema",
    "applaunchflow://schema/video-config",
    {
      title: "Promo Video Config Schema",
      description:
        "Full field-level reference for the Remotion VideoConfig: scene types and their content shapes, theme, text styles, ken burns, choreography preset ids, audio. Read before editing a promo video config.",
      mimeType: "application/json",
    },
    async (uri) => asCachedStaticJsonResource(uri.href, "editing:promoVideo", () => getFullEditorReference("promoVideo")),
  );

  server.registerResource(
    "transform-schema",
    "applaunchflow://schema/transforms",
    {
      title: "Transform Schema",
      description:
        "Supported transform_layout operations, the selector syntax and scoped edits, and the valid node types. Read before calling transform_layout.",
      mimeType: "application/json",
    },
    async (uri) => asCachedStaticJsonResource(uri.href, "schema:transforms", () => TRANSFORM_SCHEMA_RESOURCE),
  );

  server.registerResource(
    "template-catalog",
    "applaunchflow://templates",
    {
      title: "Template Catalog",
      description: "Current screenshot template catalog",
      mimeType: "application/json",
    },
    async (uri) =>
      asJsonResource(
        uri.href,
        decorateTemplatePayload(
          await client.listTemplates(),
          client.credentials.baseUrl,
        ),
      ),
  );

  server.registerResource(
    "template-preview",
    new ResourceTemplate(
      "applaunchflow://templates/{templateId}/preview/{deviceType}",
      {
        list: undefined,
      },
    ),
    {
      title: "Template Preview",
      description:
        "Rendered preview image for a screenshot template and device type.",
      mimeType: "image/png",
    },
    async (uri, { templateId, deviceType }) => {
      const resolvedTemplateId = Array.isArray(templateId)
        ? templateId[0]
        : templateId;
      const resolvedDeviceType = Array.isArray(deviceType)
        ? deviceType[0]
        : deviceType;

      if (
        !isSafeTemplateId(resolvedTemplateId) ||
        !isTemplatePreviewDeviceType(resolvedDeviceType)
      ) {
        throw new Error("Invalid template preview request");
      }

      const headers = new Headers();
      headers.set("Authorization", `Bearer ${client.credentials.token}`);

      const previewUrl = buildTemplatePreviewUrl(
        client.credentials.baseUrl,
        resolvedTemplateId,
        resolvedDeviceType,
      );
      const response = await fetch(previewUrl, {
        headers,
        signal: upstreamSignal(30_000),
      });

      if (!response.ok) {
        throw new Error(
          `Failed to fetch template preview ${resolvedTemplateId}/${resolvedDeviceType}: HTTP ${response.status}`,
        );
      }

      const mimeType = response.headers.get("content-type") || "image/png";
      const arrayBuffer = await response.arrayBuffer();
      const blob = Buffer.from(arrayBuffer).toString("base64");

      return asBinaryResource(uri.href, mimeType, blob);
    },
  );

  server.registerResource(
    "project-creation-wizard",
    "applaunchflow://wizard/project-creation",
    {
      title: "Project Creation",
      description:
        "How to create a project with create_project (App Store import or name + platform) and what to do next.",
      mimeType: "application/json",
    },
    async (uri) => asCachedStaticJsonResource(uri.href, "wizard:project-creation", () => PROJECT_CREATION_RESOURCE),
  );

  server.registerResource(
    "workflow-guide",
    "applaunchflow://guide/workflows",
    {
      title: "Workflow Guide",
      description:
        "Preferred MCP workflows for every area: project setup, screenshots, social graphics, promo and device videos, localization, export, assets, store listing text, keyword tracking",
      mimeType: "application/json",
    },
    async (uri) => asCachedStaticJsonResource(uri.href, "guide:workflows", () => WORKFLOW_GUIDE_RESOURCE),
  );

  server.registerResource(
    "devices",
    "applaunchflow://devices",
    {
      title: "Supported Devices",
      description:
        "3D devices, finishes and calibrated handheld guidance. Classic IDs are for reading saved layouts.",
      mimeType: "application/json",
    },
    async (uri) => asCachedStaticJsonResource(uri.href, "devices", () => SUPPORTED_DEVICES),
  );

  server.registerResource(
    "project-state",
    new ResourceTemplate("applaunchflow://project/{projectId}/state", {
      list: undefined,
    }),
    {
      title: "Project State",
      description: "Project state summary with variants and translations",
      mimeType: "application/json",
    },
    async (uri, { projectId }) => {
      const resolvedProjectId = Array.isArray(projectId)
        ? projectId[0]
        : projectId;
      const [project, translations, screenshotVariants] = await Promise.all([
        client.getProject(resolvedProjectId),
        client.getLayout({ generationId: resolvedProjectId }),
        client.listVariants(resolvedProjectId, "screenshots"),
      ]);

      return asJsonResource(uri.href, {
        project,
        translations,
        variants: {
          screenshots: screenshotVariants,
        },
      });
    },
  );
}
