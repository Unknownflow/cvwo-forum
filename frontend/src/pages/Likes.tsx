import { useUser } from "../context/userContext";
import { readPostsLikes } from "../api/postLikes";
import PostItem from "../components/PostItem";
import Post from "../types/Post";
import LoadingDisplay from "../components/LoadingDisplay";
import ErrorDisplay from "../components/ErrorDisplay";
import EmptyDisplay from "../components/EmptyDisplay";
import { readCommentsLikes } from "../api/commentLikes";
import CommentItem from "../components/CommentItem";
import Comment from "../types/Comment";
import SortOrder, { commentsSortOptions, DEFAULT_SORT_ORDER, postsSortOptions } from "../types/SortOrder";
import SortButton from "../components/SortButton";
import { Box, Link, Tab, Tabs, Typography } from "@mui/material";
import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link as RouterLink } from "react-router-dom";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";

type View = "posts" | "comments";

const Likes: React.FC = () => {
    const { user } = useUser();
    const [postsOrder, setPostsOrder] = useState<SortOrder>(DEFAULT_SORT_ORDER);
    const [commentsOrder, setCommentsOrder] = useState<SortOrder>(DEFAULT_SORT_ORDER);
    const [currentView, setCurrentView] = useState<View>("posts");
    const posts = useQuery<Post[]>({
        queryKey: ["postLikes", user, postsOrder],
        queryFn: () => readPostsLikes(postsOrder),
    });
    const comments = useQuery<Comment[]>({
        queryKey: ["commentLikes", user, commentsOrder],
        queryFn: () => readCommentsLikes(commentsOrder),
    });

    return (
        <>
            <Box className="page-heading">
                <FavoriteBorderIcon />
                <Typography variant="h1">Likes</Typography>
            </Box>
            <Tabs
                value={currentView}
                onChange={(_, value: View) => setCurrentView(value)}
                aria-label="Liked content"
                sx={{ mb: 3, borderBottom: 1, borderColor: "divider" }}
            >
                <Tab label="Posts" value="posts" id="liked-posts-tab" aria-controls="liked-posts-panel" />
                <Tab label="Comments" value="comments" id="liked-comments-tab" aria-controls="liked-comments-panel" />
            </Tabs>
            <Box
                role="tabpanel"
                id="liked-posts-panel"
                aria-labelledby="liked-posts-tab"
                hidden={currentView !== "posts"}
            >
                {currentView === "posts" && (
                    <Box className="discussion-list">
                        <Box className="discussion-toolbar">
                            <SortButton order={postsOrder} setOrder={setPostsOrder} sortOptions={postsSortOptions} />
                        </Box>
                        {posts.isLoading && <LoadingDisplay />}
                        {posts.isError && <ErrorDisplay type="liked posts" />}
                        {!posts.isLoading && !posts.isError && !posts.data?.length && (
                            <EmptyDisplay message="No liked posts yet." hint="Posts you like will appear here." />
                        )}
                        {posts.data?.map((post) => (
                            <Box key={post.id}>
                                <Link
                                    component={RouterLink}
                                    to={`/topics/${post.topicID}/posts`}
                                    underline="hover"
                                    sx={{ display: "inline-block", mb: 1, overflowWrap: "anywhere", fontWeight: 600 }}
                                >
                                    {post.title}
                                </Link>
                                <PostItem post={post} editable />
                            </Box>
                        ))}
                    </Box>
                )}
            </Box>
            <Box
                role="tabpanel"
                id="liked-comments-panel"
                aria-labelledby="liked-comments-tab"
                hidden={currentView !== "comments"}
            >
                {currentView === "comments" && (
                    <Box className="discussion-list">
                        <Box className="discussion-toolbar">
                            <SortButton
                                order={commentsOrder}
                                setOrder={setCommentsOrder}
                                sortOptions={commentsSortOptions}
                            />
                        </Box>
                        {comments.isLoading && <LoadingDisplay />}
                        {comments.isError && <ErrorDisplay type="liked comments" />}
                        {!comments.isLoading && !comments.isError && !comments.data?.length && (
                            <EmptyDisplay message="No liked comments yet." hint="Comments you like will appear here." />
                        )}
                        {comments.data?.map((comment) => (
                            <Box key={comment.id}>
                                <Link
                                    component={RouterLink}
                                    to={`/topics/${comment.topicID}/posts/${comment.postID}/comments`}
                                    underline="hover"
                                    sx={{ display: "inline-block", mb: 1, overflowWrap: "anywhere", fontWeight: 600 }}
                                >
                                    {comment.header}
                                </Link>
                                <CommentItem comment={comment} />
                            </Box>
                        ))}
                    </Box>
                )}
            </Box>
        </>
    );
};

export default Likes;
