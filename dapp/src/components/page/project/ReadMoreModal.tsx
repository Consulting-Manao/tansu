import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import type { FC } from "react";
import { repoReadmeQuery } from "../../../service/RepositoryMetadataService";
import { queryClient } from "../../../service/queryClient";
import Markdown from "components/utils/Markdown";

import {
  getRepositoryCloneCommand,
  getRepositoryIconInfo,
  getRepositoryReleasesUrl,
} from "../../../utils/editLinkFunctions";
import { Avatar, Button, CopyButton, Dialog } from "components/ui";

interface ReadMoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectData?: {
    name: string;
    description: string;
    organization: string;
    logoImageLink: string;
    githubUrl: string;
    websiteUrl?: string;
  };
}

const ReadMoreModal: FC<ReadMoreModalProps> = ({
  isOpen,
  onClose,
  projectData,
}) => {
  const repositoryIcon = getRepositoryIconInfo(projectData?.githubUrl);
  const releasesUrl = getRepositoryReleasesUrl(projectData?.githubUrl);
  const readme = useQuery(
    {
      ...repoReadmeQuery(projectData?.githubUrl ?? ""),
      enabled: isOpen && !!projectData?.githubUrl,
    },
    queryClient,
  );
  const readmeContent = readme.isError
    ? "Failed to load README content. Please check the repository directly."
    : readme.data
      ? readme.data.content
      : readme.isSuccess || !projectData?.githubUrl
        ? "No README available for this project."
        : "";

  const handleGoToReleases = useCallback(() => {
    if (releasesUrl) {
      window.open(releasesUrl, "_blank", "noopener");
    }
  }, [releasesUrl]);

  if (!isOpen) return null;

  return (
    <Dialog size="auto" onClose={onClose}>
      <div className="flex flex-col items-center sm:items-start gap-4 sm:gap-6">
        <Avatar
          src={projectData?.logoImageLink || undefined}
          fallbackSrc="/fallback-image.jpg"
          fallback={projectData?.name}
          alt="Project thumbnail"
          size="lg"
        />
        <div className="flex flex-col gap-3 sm:gap-4 w-full">
          <div className="flex flex-col gap-2 sm:gap-3">
            <p className="leading-4 text-ui sm:text-body text-ink-muted text-center sm:text-left">
              {projectData?.organization || ""}
            </p>
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-2 sm:gap-4">
              <p className="text-lead sm:text-section text-ink text-center sm:text-left">
                {projectData?.name || ""}
              </p>
              <div className="flex items-center gap-3">
                {projectData?.githubUrl && (
                  <a
                    href={projectData.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <img
                      src={repositoryIcon.src}
                      alt={repositoryIcon.label}
                      className="w-4 h-4"
                    />
                  </a>
                )}
                {projectData?.websiteUrl && (
                  <a
                    href={projectData.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <img
                      src="/icons/logos/web.svg"
                      alt="Website"
                      className="w-4 h-4"
                    />
                  </a>
                )}
              </div>
            </div>
            <p className="text-ui sm:text-body text-ink text-center sm:text-left max-w-full break-words">
              {projectData?.description || ""}
            </p>
          </div>

          <div className="relative flex flex-col items-center w-full">
            <div className="flex flex-col gap-4 sm:gap-6 w-full">
              <div className="flex max-sm:flex-col gap-2 sm:gap-4">
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <CopyButton
                    textToCopy={
                      getRepositoryCloneCommand(projectData?.githubUrl) || ""
                    }
                    showText={true}
                    text="Clone Repository"
                    className="w-full sm:w-auto p-2 sm:py-2 sm:px-7 lg:py-4 lg:px-7 bg-sunken"
                  />
                </div>
                {releasesUrl ? (
                  <Button tone="secondary" onClick={handleGoToReleases}>
                    Go to Releases
                  </Button>
                ) : null}
              </div>
              <Markdown
                className="border border-line rounded h-auto max-h-[60vh] overflow-y-auto overflow-x-hidden p-4"
                baseUrl={readme.data?.rawBaseUrl}
              >
                {readmeContent || projectData?.description || ""}
              </Markdown>
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
};

export default ReadMoreModal;
