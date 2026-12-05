import PostItem from "../components/PostItem";
import Post from "../types/Post";
import { readPostsByUser } from "../api/post";
import LoadingDisplay from "../components/LoadingDisplay";
import ErrorDisplay from "../components/ErrorDisplay";
import EmptyDisplay from "../components/EmptyDisplay";
import { Box, Link, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import React from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import AccountCircleIcon from "@mui/icons-material/AccountCircleOutlined";

const UserProfile: React.FC = () => {
    const { user } = useParams<{ user: string }>();
    const { isLoading, isError, data } = useQuery<Post[]>({
        queryKey: ["userPosts", user],
        queryFn: () => readPostsByUser(user || ""),
    });
    return (
        <>
            <Box className="page-heading">
                <AccountCircleIcon />
                <Typography variant="h1">{user}&apos;s posts</Typography>
            </Box>
            <Box className="discussion-list">
                {isLoading && <LoadingDisplay />}
                {isError && <ErrorDisplay type={user + " posts"} />}
                {!isLoading && !isError && !data?.length && <EmptyDisplay message="No posts found." />}
                {data?.map((post) => (
                    <Box key={post.id} sx={{ minWidth: 0 }}>
                        <Link
                            component={RouterLink}
                            to={`/topics/${post.topicID}/posts`}
                            underline="hover"
                            sx={{ display: "inline-block", mb: 1, overflowWrap: "anywhere", fontWeight: 600 }}
                        >
                            {post.title}
                        </Link>
                        <PostItem post={post} editable={false} />
                    </Box>
                ))}
            </Box>
        </>
    );
};

export default UserProfile;
