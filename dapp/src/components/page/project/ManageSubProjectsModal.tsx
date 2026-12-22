import { useQueries } from "@tanstack/react-query";
import { Buffer } from "buffer";
import { useState } from "react";
import { toast } from "utils/utils";
import { projectKeyHex } from "utils/projectKey";
import {
  projectByKeyQuery,
  projectQuery,
  setSubProjects,
} from "@service/ProjectService";
import { queryClient } from "@service/queryClient";
import type { Project } from "../../../../packages/tansu";
import { Button, Dialog, Input, type ButtonSize } from "components/ui";

/** The contract's limit. */
const MAX_SUB_PROJECTS = 10;

/**
 * For maintainers: the projects an organization groups. Saving replaces
 * them all, so the dialog starts from the chain, and keeps them by key: one
 * whose name cannot be read stays. One added must exist.
 */
const ManageSubProjectsModal = ({
  project,
  size,
  block,
}: {
  project: Project;
  size?: ButtonSize;
  block?: boolean;
}) => {
  // The list being edited, by key in hex; `null` while it is read.
  const [keys, setKeys] = useState<string[] | null>(null);
  const reads = useQueries(
    { queries: (keys ?? []).map(projectByKeyQuery) },
    queryClient,
  );
  const [newProjectName, setNewProjectName] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const handleOpen = async () => {
    setKeys(null);
    setError(null);
    setIsOpen(true);
    try {
      const fresh = await queryClient.query({
        ...projectQuery(project.name),
        staleTime: 0,
      });
      setKeys(
        (fresh?.sub_projects ?? []).map((key) =>
          Buffer.from(key).toString("hex"),
        ),
      );
    } catch (err: any) {
      setError(`Could not read the current sub-projects: ${err.message}`);
    }
  };

  const handleClose = () => {
    if (!isLoading) setIsOpen(false);
  };

  const label = (key: string) => {
    const read = reads[keys?.indexOf(key) ?? -1];
    const short = `${key.slice(0, 8)}…`;
    if (read?.data) return read.data.name;
    if (read?.isSuccess) return `Unknown project (${short})`;
    return read?.isError
      ? `Unreadable project (${short})`
      : `Loading project (${short})`;
  };

  const handleAddProject = async () => {
    if (!keys) return;
    const name = newProjectName.trim();
    const key = projectKeyHex(name);
    const problem = !name
      ? "Project name cannot be empty"
      : key === projectKeyHex(project.name)
        ? "A project cannot be its own sub-project"
        : keys.includes(key)
          ? "Project already in list"
          : keys.length >= MAX_SUB_PROJECTS
            ? `An organization has at most ${MAX_SUB_PROJECTS} sub-projects`
            : null;
    if (problem) {
      setError(problem);
      return;
    }
    setIsChecking(true);
    try {
      const found = await queryClient.query({
        ...projectQuery(name),
        staleTime: 0,
      });
      if (!found) throw new Error(`No project is named "${name}"`);
      setKeys((list) => list && [...list, key]);
      setNewProjectName("");
      setError(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsChecking(false);
    }
  };

  const handleSubmit = async () => {
    if (!keys) return;
    setIsLoading(true);
    setError(null);
    try {
      await setSubProjects(project.name, keys);
      toast.success(
        "Sub-projects updated",
        "Project sub-projects have been updated successfully.",
      );
      setIsOpen(false);
    } catch (err: any) {
      setError(err.message || "Failed to update sub-projects");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <Button tone="secondary" size={size} block={block} onClick={handleOpen}>
        Sub-projects
      </Button>

      {isOpen && (
        <Dialog size="auto" onClose={handleClose}>
          <div className="flex flex-col gap-6 w-full">
            <h6 className="text-lead font-medium text-ink">Sub-Projects</h6>

            {error && (
              <div
                role="alert"
                className="p-3 bg-danger-soft border border-danger/40 rounded-control"
              >
                <p className="text-ui text-danger">{error}</p>
              </div>
            )}

            {!keys && !error && (
              <p className="text-ui text-ink-muted">
                Reading the current sub-projects...
              </p>
            )}

            {keys && keys.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-ui font-medium text-ink">
                  Current sub-projects
                </p>
                <ul className="border border-line rounded-control divide-y divide-line">
                  {keys.map((key) => (
                    <li
                      key={key}
                      className="flex items-center justify-between gap-2 px-3 py-2"
                    >
                      <span className="text-ui text-ink truncate">
                        {label(key)}
                      </span>
                      <Button
                        tone="secondary"
                        onClick={() =>
                          setKeys(
                            (list) => list && list.filter((k) => k !== key),
                          )
                        }
                        disabled={isLoading}
                        className="shrink-0 text-label py-1 px-2"
                        aria-label={`Remove ${label(key)}`}
                      >
                        Remove
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex gap-2">
              <Input
                type="text"
                aria-label="Project name"
                placeholder="Enter project name"
                value={newProjectName}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setNewProjectName(e.target.value)
                }
                onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                  if (e.key === "Enter") handleAddProject();
                }}
                className="flex-1"
              />
              <Button
                onClick={handleAddProject}
                disabled={!keys || isLoading || isChecking}
                loading={isChecking}
              >
                Add
              </Button>
            </div>

            <div className="flex justify-end gap-3">
              <Button
                onClick={handleClose}
                tone="secondary"
                disabled={isLoading}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={!keys || isLoading || isChecking}
                loading={isLoading}
              >
                Save Changes
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
};

export default ManageSubProjectsModal;
