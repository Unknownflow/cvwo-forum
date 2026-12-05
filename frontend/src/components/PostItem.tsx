import EditModeAction from "./EditModeAction";
import ViewModeAction from "./ViewModeAction";
import PostLikeAction from "./PostLikeAction";
import ErrorDisplay from "./ErrorDisplay";
import Post from "../types/Post";
import { useDeletePost, useUpdatePost } from "../hooks/posts";
import useSnackBar from "../hooks/useSnackBar";
import { useUser } from "../context/userContext";
import { formatDateTime } from "../utils/utils";
import React, { useState } from "react";
import { Box, Button, Card, CardContent, Link, Snackbar, TextField, Typography } from "@mui/material";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import CommentIcon from "@mui/icons-material/ChatBubbleOutline";

type Props = {
    post: Post;
    editable: boolean;
};

const PostItem: React.FC<Props> = ({ post, editable }) => {
    const [isEditing, setIsEditing] = useState<boolean>(false);
    const [editedPost, setEditedPost] = useState<{ header: string; body: string }>({ header: "", body: "" });
    const { snackBar, showSnackBar, handleSnackBarClose } = useSnackBar();
    const navigate = useNavigate();
    const updatePostMutation = useUpdatePost(post.topicID);
    const deletePostMutation = useDeletePost(post.topicID);
    const { user } = useUser();
    const isEditable = editable && post.author == user;

    const handleNavigate = () => {
        navigate("/topics/" + post.topicID + "/posts/" + post.id + "/comments");
    };

    const handleConfirmEdit = () => {
        const trimmedHeader = editedPost.header.trim();
        const trimmedBody = editedPost.body.trim();

        if (!trimmedHeader || !trimmedBody) {
            showSnackBar("Header and body must not be empty!");
            return;
        }

        const updatedPost: Post = { ...post, body: trimmedBody, header: trimmedHeader };

        updatePostMutation.mutate(updatedPost, {
            onSuccess: () => {
                setIsEditing(false);
                showSnackBar("Post updated successfully!");
            },
            onError: () => {
                showSnackBar("Failed to update post.");
            },
        });
    };

    const handleStartEdit = () => {
        setIsEditing(true);
        setEditedPost({ header: post.header, body: post.body });
    };

    const handleCancelEdit = () => {
        setIsEditing(false);
        setEditedPost({ header: "", body: "" });
    };

    const handleDelete = () => {
        deletePostMutation.mutate(post.id, {
            onSuccess: () => {
                showSnackBar("Post deleted successfully!");
            },
            onError: () => {
                showSnackBar("Failed to delete post");
            },
        });
    };

    const isLoading = updatePostMutation.isPending || deletePostMutation.isPending;

    if (!post) {
        return <ErrorDisplay type="post" />;
    }

    return (
        <Card component="article" sx={{ width: "100%" }}>
            {isEditing ? (
                <CardContent>
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        <TextField
                            autoFocus
                            value={editedPost.header}
                            required
                            label="Header"
                            disabled={isLoading}
                            onChange={(event) => setEditedPost({ ...editedPost, header: event.target.value })}
                        />
                        <TextField
                            value={editedPost.body}
                            required
                            label="Body"
                            disabled={isLoading}
                            multiline
                            rows={4}
                            onChange={(event) => setEditedPost({ ...editedPost, body: event.target.value })}
                        />
                        <Box sx={{ display: "flex", gap: 1 }}>
                            <EditModeAction
                                handleCancelEdit={handleCancelEdit}
                                handleConfirmEdit={handleConfirmEdit}
                                isLoading={isLoading}
                            />
                        </Box>
                    </Box>
                </CardContent>
            ) : (
                <>
                    <Box className="post-header">
                        <Box className="post-heading">
                            <Typography variant="h6" component="h2">
                                <Link component={RouterLink} to={`/topics/${post.topicID}/posts/${post.id}/comments`}>
                                    {post.header}
                                </Link>
                            </Typography>
                            <Typography className="post-meta" component="p">
                                by{" "}
                                <Link component={RouterLink} to={"/users/" + post.author} underline="hover">
                                    {post.author}
                                </Link>
                                {" · "}
                                <time dateTime={post.createdAt}>{formatDateTime(post.createdAt)}</time>
                            </Typography>
                        </Box>
                        {isEditable && (
                            <Box className="post-actions">
                                <ViewModeAction
                                    handleStartEdit={handleStartEdit}
                                    handleDelete={handleDelete}
                                    isLoading={isLoading}
                                    isPending={deletePostMutation.isPending}
                                    type="post"
                                />
                            </Box>
                        )}
                    </Box>
                    <Typography className="post-body">{post.body}</Typography>
                </>
            )}
            <Box className="discussion-footer" sx={{ justifyContent: "flex-start", columnGap: 2 }}>
                <PostLikeAction postID={post.id} topicID={post.topicID} likesCount={post.likesCount} />
                <Button
                    size="small"
                    startIcon={<CommentIcon fontSize="small" />}
                    aria-label={`${post.commentsCount} comments on ${post.header}`}
                    onClick={handleNavigate}
                    sx={{
                        color: "primary.main",
                        fontVariantNumeric: "tabular-nums",
                        borderLeft: 1,
                        borderColor: "divider",
                        borderRadius: 0,
                        px: 2,
                    }}
                >
                    {post.commentsCount} {post.commentsCount === 1 ? "comment" : "comments"}
                </Button>
            </Box>
            <Snackbar
                open={snackBar.open}
                autoHideDuration={2500}
                onClose={handleSnackBarClose}
                message={snackBar.message}
                anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            />
        </Card>
    );
};

export default PostItem;
